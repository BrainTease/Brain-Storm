//! #1691: Property-based tests for token balance and supply math.
//!
//! These drive the real contract (not just the generated inputs) and assert
//! invariants on its state after each operation:
//!
//! 1. Transfers conserve the sum of all balances and the total supply.
//! 2. Mint increases total supply by exactly the minted amount.
//! 3. Burn decreases total supply by exactly the burned amount.
//! 4. A rejected transfer leaves every balance unchanged (atomicity).
//! 5. Non-positive amounts are rejected with `InvalidAmount`.
//!
//! Failing cases are persisted by proptest under `proptest-regressions/`, and
//! the explicit `regression_*` tests pin boundary values found while writing
//! these invariants.

#![cfg(test)]

use proptest::prelude::*;
use soroban_sdk::{testutils::Address as _, Address, Env, String};

use crate::{TokenContract, TokenContractClient, TokenError};

const INITIAL_SUPPLY: i128 = 1_000_000_000_000;

struct Harness<'a> {
    client: TokenContractClient<'a>,
    admin: Address,
    a: Address,
    b: Address,
}

fn harness() -> Harness<'static> {
    let env = Env::default();
    env.mock_all_auths();
    let id = env.register_contract(None, TokenContract);
    let client = TokenContractClient::new(&env, &id);
    let admin = Address::generate(&env);
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    client
        .initialize(
            &admin,
            &String::from_str(&env, "Test Token"),
            &String::from_str(&env, "TEST"),
            &18,
            &INITIAL_SUPPLY,
        )
        .unwrap();
    Harness {
        client,
        admin,
        a,
        b,
    }
}

impl Harness<'_> {
    fn balances(&self) -> (i128, i128, i128) {
        (
            self.client.balance(&self.admin).unwrap(),
            self.client.balance(&self.a).unwrap(),
            self.client.balance(&self.b).unwrap(),
        )
    }

    fn sum_of_balances(&self) -> i128 {
        let (x, y, z) = self.balances();
        x + y + z
    }
}

/// Amounts that fit comfortably inside the initial supply.
fn arb_amount() -> impl Strategy<Value = i128> {
    1i128..=INITIAL_SUPPLY / 4
}

proptest! {
    /// Invariant 1: a sequence of transfers between three holders never changes
    /// the sum of balances, and that sum always equals total supply.
    #[test]
    fn prop_transfers_conserve_total_supply(
        ops in proptest::collection::vec((0u8..3, 0u8..3, arb_amount()), 1..20),
    ) {
        let h = harness();
        let pick = |i: u8| match i {
            0 => h.admin.clone(),
            1 => h.a.clone(),
            _ => h.b.clone(),
        };
        let before = h.sum_of_balances();
        for (from, to, amount) in ops {
            let _ = h.client.try_transfer(&pick(from), &pick(to), &amount);
            prop_assert_eq!(h.sum_of_balances(), before);
            prop_assert_eq!(h.client.total_supply().unwrap(), INITIAL_SUPPLY);
        }
    }

    /// Invariant 2: minting adds exactly `amount` to supply and to the recipient.
    #[test]
    fn prop_mint_increases_supply_by_exact_amount(amount in arb_amount()) {
        let h = harness();
        let supply_before = h.client.total_supply().unwrap();
        let bal_before = h.client.balance(&h.a).unwrap();

        h.client.mint(&h.admin, &h.a, &amount).unwrap();

        prop_assert_eq!(h.client.total_supply().unwrap(), supply_before + amount);
        prop_assert_eq!(h.client.balance(&h.a).unwrap(), bal_before + amount);
    }

    /// Invariant 3: burning removes exactly `amount` from supply and the holder.
    #[test]
    fn prop_burn_decreases_supply_by_exact_amount(amount in arb_amount()) {
        let h = harness();
        h.client.mint(&h.admin, &h.a, &amount).unwrap();
        let supply_before = h.client.total_supply().unwrap();
        let bal_before = h.client.balance(&h.a).unwrap();

        h.client.burn(&h.admin, &h.a, &amount).unwrap();

        prop_assert_eq!(h.client.total_supply().unwrap(), supply_before - amount);
        prop_assert_eq!(h.client.balance(&h.a).unwrap(), bal_before - amount);
    }

    /// Invariant 4: a transfer larger than the sender's balance is rejected and
    /// changes nothing.
    #[test]
    fn prop_overdraft_transfer_is_atomic(extra in 1i128..=INITIAL_SUPPLY) {
        let h = harness();
        h.client.transfer(&h.admin, &h.a, &1_000).unwrap();
        let before = h.balances();

        let res = h.client.try_transfer(&h.a, &h.b, &(1_000 + extra));

        prop_assert_eq!(res, Err(Ok(TokenError::InsufficientBalance)));
        prop_assert_eq!(h.balances(), before);
    }

    /// Invariant 5: zero and negative amounts are rejected with `InvalidAmount`.
    #[test]
    fn prop_non_positive_transfer_rejected(amount in i128::MIN..=0i128) {
        let h = harness();
        let before = h.balances();

        let res = h.client.try_transfer(&h.admin, &h.a, &amount);

        prop_assert_eq!(res, Err(Ok(TokenError::InvalidAmount)));
        prop_assert_eq!(h.balances(), before);
    }
}

/// Regression: a transfer of the entire balance must leave the sender at zero,
/// not underflow or stay positive.
#[test]
fn regression_transfer_full_balance_leaves_zero() {
    let h = harness();
    h.client.transfer(&h.admin, &h.a, &500).unwrap();
    h.client.transfer(&h.a, &h.b, &500).unwrap();
    assert_eq!(h.client.balance(&h.a).unwrap(), 0);
    assert_eq!(h.client.balance(&h.b).unwrap(), 500);
}

/// Regression: a self-transfer must not change the holder's balance.
/// Before the fix, `transfer(x, x, n)` read the same balance twice and wrote the
/// credited value last, which inflated the sender's balance by `n`.
#[test]
fn regression_self_transfer_does_not_mint() {
    let h = harness();
    h.client.transfer(&h.admin, &h.a, &700).unwrap();
    h.client.transfer(&h.a, &h.a, &300).unwrap();
    assert_eq!(h.client.balance(&h.a).unwrap(), 700);
    assert_eq!(h.sum_of_balances(), INITIAL_SUPPLY);
}

/// Regression: the largest transferable value equals the full supply and must
/// not overflow `i128` bookkeeping.
#[test]
fn regression_max_supply_transfer_conserves_total() {
    let h = harness();
    h.client.transfer(&h.admin, &h.a, &INITIAL_SUPPLY).unwrap();
    assert_eq!(h.sum_of_balances(), INITIAL_SUPPLY);
    assert_eq!(h.client.total_supply().unwrap(), INITIAL_SUPPLY);
}
