#![allow(dead_code)]

use {
    anchor_lang::{
        prelude::Pubkey,
        solana_program::{clock::Clock, instruction::Instruction, program_pack::Pack, system_program},
        AccountDeserialize, InstructionData, ToAccountMetas,
    },
    anchor_spl::token::spl_token::{self, state::Mint},
    funds_circle::{error::CircleError, state::Circle},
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

impl Env {
    pub fn new() -> Self {
        let mut svm = LiteSVM::new();
        let bytes = include_bytes!(concat!(
            env!("CARGO_TARGET_TMPDIR"),
            "/../deploy/funds_circle.so"
        ));
        svm.add_program(funds_circle::id(), bytes).unwrap();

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
        svm.set_account(
            mint,
            Account {
                lamports: 1_000_000_000,
                data,
                owner: spl_token::ID,
                executable: false,
                rent_epoch: 0,
            },
        )
        .unwrap();
        Env { svm, mint }
    }

    /// A keypair with SOL for fees and rent.
    pub fn user(&mut self) -> Keypair {
        let kp = Keypair::new();
        self.svm.airdrop(&kp.pubkey(), 10_000_000_000).unwrap();
        kp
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
