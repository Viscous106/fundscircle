#![allow(dead_code)]

use {
    anchor_lang::{
        prelude::Pubkey,
        solana_program::{clock::Clock, instruction::Instruction, program_pack::Pack, system_program},
        AccountDeserialize, InstructionData, ToAccountMetas,
    },
    anchor_spl::token::spl_token::{
        self,
        state::{Account as SplAccount, AccountState, Mint},
    },
    funds_circle::{
        error::CircleError,
        state::{Circle, Member},
    },
    litesvm::{
        types::{FailedTransactionMetadata, TransactionMetadata},
        LiteSVM,
    },
    solana_account::Account,
    solana_keypair::Keypair,
    solana_message::{Message, VersionedMessage},
    solana_signer::Signer,
    solana_transaction::versioned::VersionedTransaction,
};

pub type TxResult = Result<TransactionMetadata, FailedTransactionMetadata>;

pub const CONTRIBUTION: u64 = 100_000_000; // 100 tokens (6 decimals)
pub const DEPOSIT: u64 = 100_000_000;
pub const ROUND_SECS: i64 = 60;

pub struct Env {
    pub svm: LiteSVM,
    pub mint: Pubkey,
}

/// A test participant: a funded wallet and its token account for the env mint.
pub struct Player {
    pub wallet: Keypair,
    pub token: Pubkey,
}

impl Player {
    pub fn key(&self) -> Pubkey {
        self.wallet.pubkey()
    }
}

impl Env {
    pub fn new() -> Self {
        let mut svm = LiteSVM::new();
        let bytes = include_bytes!(concat!(
            env!("CARGO_TARGET_TMPDIR"),
            "/../deploy/funds_circle.so"
        ));
        svm.add_program(funds_circle::id(), bytes).unwrap();

        let mut env = Env { svm, mint: Pubkey::default() };
        env.mint = env.new_mint();
        env
    }

    /// Create an initialised 6-decimal SPL mint account directly in the SVM.
    pub fn new_mint(&mut self) -> Pubkey {
        let mint = Pubkey::new_unique();
        let mut data = vec![0u8; Mint::LEN];
        Mint::pack(
            Mint {
                mint_authority: None.into(),
                supply: 0,
                decimals: 6,
                is_initialized: true,
                freeze_authority: None.into(),
            },
            &mut data,
        )
        .unwrap();
        self.put_account(mint, data, spl_token::ID);
        mint
    }

    fn put_account(&mut self, key: Pubkey, data: Vec<u8>, owner: Pubkey) {
        self.svm
            .set_account(
                key,
                Account { lamports: 1_000_000_000, data, owner, executable: false, rent_epoch: 0 },
            )
            .unwrap();
    }

    /// An initialised SPL token account for `mint` owned by `owner`, holding `amount`.
    pub fn token_account_for(&mut self, mint: &Pubkey, owner: &Pubkey, amount: u64) -> Pubkey {
        let key = Pubkey::new_unique();
        let mut data = vec![0u8; SplAccount::LEN];
        SplAccount::pack(
            SplAccount {
                mint: *mint,
                owner: *owner,
                amount,
                delegate: None.into(),
                state: AccountState::Initialized,
                is_native: None.into(),
                delegated_amount: 0,
                close_authority: None.into(),
            },
            &mut data,
        )
        .unwrap();
        self.put_account(key, data, spl_token::ID);
        key
    }

    pub fn token_balance(&self, token_account: &Pubkey) -> u64 {
        let acc = self.svm.get_account(token_account).expect("token account exists");
        SplAccount::unpack(&acc.data).unwrap().amount
    }

    /// A keypair with SOL for fees and rent.
    pub fn user(&mut self) -> Keypair {
        let kp = Keypair::new();
        self.svm.airdrop(&kp.pubkey(), 10_000_000_000).unwrap();
        kp
    }

    /// A funded wallet plus a token account (env mint) holding `tokens`.
    pub fn player(&mut self, tokens: u64) -> Player {
        let wallet = self.user();
        let mint = self.mint;
        let token = self.token_account_for(&mint, &wallet.pubkey(), tokens);
        Player { wallet, token }
    }

    pub fn member(&self, member: &Pubkey) -> Member {
        let acc = self.svm.get_account(member).expect("member account exists");
        Member::try_deserialize(&mut acc.data.as_slice()).unwrap()
    }

    /// Create a circle (creator is a plain funded wallet, not a member) and return its address.
    pub fn open_circle(&mut self, max_members: u8) -> Pubkey {
        let creator = self.user();
        let ix = create_circle_ix(
            &creator.pubkey(),
            &self.mint,
            1,
            CONTRIBUTION,
            DEPOSIT,
            max_members,
            ROUND_SECS,
        );
        self.send(&[ix], &creator, &[]).expect("create_circle");
        circle_pda(&creator.pubkey(), 1)
    }

    pub fn join(&mut self, circle: &Pubkey, p: &Player) -> TxResult {
        let ix = join_ix(&p.wallet.pubkey(), circle, &p.token);
        self.send(&[ix], &p.wallet, &[])
    }

    pub fn contribute(&mut self, circle: &Pubkey, p: &Player) -> TxResult {
        let ix = contribute_ix(&p.wallet.pubkey(), circle, &p.token);
        self.send(&[ix], &p.wallet, &[])
    }

    pub fn leave(&mut self, circle: &Pubkey, p: &Player) -> TxResult {
        let ix = leave_ix(&p.wallet.pubkey(), circle, &p.token);
        self.send(&[ix], &p.wallet, &[])
    }

    pub fn send(&mut self, ixs: &[Instruction], payer: &Keypair, extra: &[&Keypair]) -> TxResult {
        let blockhash = self.svm.latest_blockhash();
        let msg = Message::new_with_blockhash(ixs, Some(&payer.pubkey()), &blockhash);
        let mut signers: Vec<&Keypair> = vec![payer];
        signers.extend_from_slice(extra);
        let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(msg), &signers).unwrap();
        let res = self.svm.send_transaction(tx);
        // Avoid AlreadyProcessed when an identical tx is sent twice in a test.
        self.svm.expire_blockhash();
        res
    }

    pub fn circle(&self, circle: &Pubkey) -> Circle {
        let acc = self.svm.get_account(circle).expect("circle account exists");
        Circle::try_deserialize(&mut acc.data.as_slice()).unwrap()
    }

    /// Move the on-chain clock forward by `secs` seconds.
    pub fn warp_secs(&mut self, secs: i64) {
        let mut clock = self.svm.get_sysvar::<Clock>();
        clock.unix_timestamp += secs;
        self.svm.set_sysvar::<Clock>(&clock);
    }

    pub fn now(&self) -> i64 {
        self.svm.get_sysvar::<Clock>().unix_timestamp
    }
}

pub fn circle_pda(creator: &Pubkey, id: u64) -> Pubkey {
    Pubkey::find_program_address(
        &[b"circle", creator.as_ref(), &id.to_le_bytes()],
        &funds_circle::id(),
    )
    .0
}

pub fn vault_pda(circle: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[b"vault", circle.as_ref()], &funds_circle::id()).0
}

pub fn member_pda(circle: &Pubkey, wallet: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[b"member", circle.as_ref(), wallet.as_ref()], &funds_circle::id()).0
}

pub fn create_circle_ix(
    creator: &Pubkey,
    mint: &Pubkey,
    circle_id: u64,
    contribution: u64,
    deposit: u64,
    max_members: u8,
    round_secs: i64,
) -> Instruction {
    let circle = circle_pda(creator, circle_id);
    Instruction::new_with_bytes(
        funds_circle::id(),
        &funds_circle::instruction::CreateCircle {
            circle_id,
            contribution,
            deposit,
            max_members,
            round_secs,
        }
        .data(),
        funds_circle::accounts::CreateCircle {
            creator: *creator,
            mint: *mint,
            circle,
            vault: vault_pda(&circle),
            token_program: spl_token::ID,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

pub fn join_ix(wallet: &Pubkey, circle: &Pubkey, member_token: &Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        funds_circle::id(),
        &funds_circle::instruction::JoinCircle {}.data(),
        funds_circle::accounts::JoinCircle {
            wallet: *wallet,
            circle: *circle,
            member: member_pda(circle, wallet),
            vault: vault_pda(circle),
            member_token: *member_token,
            token_program: spl_token::ID,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

pub fn leave_ix(wallet: &Pubkey, circle: &Pubkey, member_token: &Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        funds_circle::id(),
        &funds_circle::instruction::LeaveCircle {}.data(),
        funds_circle::accounts::LeaveCircle {
            wallet: *wallet,
            circle: *circle,
            member: member_pda(circle, wallet),
            vault: vault_pda(circle),
            member_token: *member_token,
            token_program: spl_token::ID,
        }
        .to_account_metas(None),
    )
}

pub fn contribute_ix(wallet: &Pubkey, circle: &Pubkey, member_token: &Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        funds_circle::id(),
        &funds_circle::instruction::Contribute {}.data(),
        funds_circle::accounts::Contribute {
            wallet: *wallet,
            circle: *circle,
            member: member_pda(circle, wallet),
            vault: vault_pda(circle),
            member_token: *member_token,
            token_program: spl_token::ID,
        }
        .to_account_metas(None),
    )
}

/// Expected on-chain error code for a CircleError (Anchor custom errors start at 6000).
pub fn code(e: CircleError) -> u32 {
    6000 + e as u32
}

/// Pull the custom program error code out of a failed transaction.
pub fn custom_code(res: &TxResult) -> Option<u32> {
    use solana_instruction_error::InstructionError;
    use solana_transaction_error::TransactionError;
    match res {
        Err(f) => match &f.err {
            TransactionError::InstructionError(_, InstructionError::Custom(c)) => Some(*c),
            _ => None,
        },
        Ok(_) => None,
    }
}
