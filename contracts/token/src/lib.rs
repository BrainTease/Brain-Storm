#![no_std]
extern crate alloc;
use alloc::format;

use soroban_sdk::{contract, contractimpl, Address, Env, String, Symbol};
use brain_storm_shared::constants::{
    STORAGE_TTL_EXTEND_TO as TTL_EXTEND_TO, STORAGE_TTL_THRESHOLD as TTL_THRESHOLD,
};
use brain_storm_shared::events as shared_events;

mod types;
pub use types::*;

/// Token contract with checked arithmetic operations
/// All balance operations use checked_add/checked_sub to prevent overflow/underflow

#[contract]
pub struct TokenContract;

#[contractimpl]
impl TokenContract {
    // ============================================
    // # Initialization
    // ============================================

    pub fn initialize(
        env: Env,
        admin: Address,
        name: String,
        symbol: String,
        decimals: u32,
        initial_supply: i128,
    ) -> Result<(), TokenError> {
        admin.require_auth();

        // Guard against double-initialization (issue #1318).
        // If the admin key already exists the contract has already been set up.
        if env
            .storage()
            .instance()
            .has(&Symbol::new(&env, "admin"))
        {
            return Err(TokenError::Unauthorized);
        }

        // Check initial supply is valid
        if initial_supply <= 0 {
            return Err(TokenError::InvalidAmount);
        }

        // Store token state
        let state = TokenState {
            name,
            symbol,
            decimals,
            total_supply: initial_supply,
        };
        env.storage().instance().set(&Symbol::new(&env, "state"), &state);

        // Mint initial supply to admin
        let balance = Balance {
            amount: initial_supply,
            last_updated: env.ledger().timestamp(),
        };
        let admin_balance_key = Symbol::new(&env, &format!("balance_{:?}", admin));
        env.storage().persistent().set(&admin_balance_key, &balance);
        env.storage().persistent().extend_ttl(&admin_balance_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        env.storage().instance().set(&Symbol::new(&env, "admin"), &admin);

        Ok(())
    }

    // ============================================
    // # Balance Operations with Checked Arithmetic
    // ============================================

    /// Transfer tokens from one account to another
    pub fn transfer(
        env: Env,
        from: Address,
        to: Address,
        amount: i128,
    ) -> Result<(), TokenError> {
        from.require_auth();

        // Validate amount
        if amount <= 0 {
            return Err(TokenError::InvalidAmount);
        }

        // Get balances with checked operations
        let from_balance = Self::get_balance_internal(&env, &from)?;

        // Self-transfer leaves balances unchanged. Without this guard both reads
        // return the same balance, and the credit written last would inflate the
        // sender's balance by `amount`.
        if from == to {
            if from_balance < amount {
                return Err(TokenError::InsufficientBalance);
            }
            shared_events::emit_transfer(&env, &from, &to, amount);
            return Ok(());
        }

        let to_balance = Self::get_balance_internal(&env, &to)?;

        // Check sufficient balance using checked_sub
        let new_from_balance = from_balance
            .checked_sub(amount)
            .ok_or(TokenError::InsufficientBalance)?;

        // Update balances with checked_add
        let new_to_balance = to_balance
            .checked_add(amount)
            .ok_or(TokenError::ArithmeticError)?;

        // Store updated balances
        let from_balance_obj = Balance {
            amount: new_from_balance,
            last_updated: env.ledger().timestamp(),
        };
        let to_balance_obj = Balance {
            amount: new_to_balance,
            last_updated: env.ledger().timestamp(),
        };

        let from_key = Symbol::new(&env, &format!("balance_{:?}", from));
        let to_key = Symbol::new(&env, &format!("balance_{:?}", to));
        env.storage().persistent().set(&from_key, &from_balance_obj);
        env.storage().persistent().extend_ttl(&from_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage().persistent().set(&to_key, &to_balance_obj);
        env.storage().persistent().extend_ttl(&to_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        // Emit transfer event via shared schema
        shared_events::emit_transfer(&env, &from, &to, amount);

        Ok(())
    }

    /// Mint new tokens (admin only)
    pub fn mint(
        env: Env,
        admin: Address,
        to: Address,
        amount: i128,
    ) -> Result<(), TokenError> {
        admin.require_auth();

        // Validate admin using shared helper predicate
        let stored_admin: Address = env.storage().instance().get(&Symbol::new(&env, "admin"))
            .ok_or(TokenError::Unauthorized)?;
        if admin != stored_admin {
            return Err(TokenError::Unauthorized);
        }

        // Validate amount
        if amount <= 0 {
            return Err(TokenError::InvalidAmount);
        }

        // Get current state
        let mut state: TokenState = env.storage().instance().get(&Symbol::new(&env, "state"))
            .ok_or(TokenError::ArithmeticError)?;

        // Update total supply with checked_add
        let new_total_supply = state.total_supply
            .checked_add(amount)
            .ok_or(TokenError::ArithmeticError)?;
        state.total_supply = new_total_supply;

        // Update recipient balance
        let to_balance = Self::get_balance_internal(&env, &to)?;
        let new_to_balance = to_balance
            .checked_add(amount)
            .ok_or(TokenError::ArithmeticError)?;

        let balance_key = Symbol::new(&env, &format!("balance_{:?}", to));
        let balance_obj = Balance {
            amount: new_to_balance,
            last_updated: env.ledger().timestamp(),
        };
        env.storage().persistent().set(&balance_key, &balance_obj);
        env.storage().persistent().extend_ttl(&balance_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        // Store updated state
        env.storage().instance().set(&Symbol::new(&env, "state"), &state);

        // Emit mint event via shared schema
        shared_events::emit_mint(&env, &to, amount);

        Ok(())
    }

    /// Burn tokens (admin only)
    pub fn burn(
        env: Env,
        admin: Address,
        from: Address,
        amount: i128,
    ) -> Result<(), TokenError> {
        admin.require_auth();

        // Validate admin using shared helper predicate
        let stored_admin: Address = env.storage().instance().get(&Symbol::new(&env, "admin"))
            .ok_or(TokenError::Unauthorized)?;
        if admin != stored_admin {
            return Err(TokenError::Unauthorized);
        }

        // Validate amount
        if amount <= 0 {
            return Err(TokenError::InvalidAmount);
        }

        // Get current state
        let mut state: TokenState = env.storage().instance().get(&Symbol::new(&env, "state"))
            .ok_or(TokenError::ArithmeticError)?;

        // Update total supply with checked_sub
        let new_total_supply = state.total_supply
            .checked_sub(amount)
            .ok_or(TokenError::ArithmeticError)?;
        state.total_supply = new_total_supply;

        // Update from balance
        let from_balance = Self::get_balance_internal(&env, &from)?;
        let new_from_balance = from_balance
            .checked_sub(amount)
            .ok_or(TokenError::InsufficientBalance)?;

        let balance_key = Symbol::new(&env, &format!("balance_{:?}", from));
        let balance_obj = Balance {
            amount: new_from_balance,
            last_updated: env.ledger().timestamp(),
        };
        env.storage().persistent().set(&balance_key, &balance_obj);
        env.storage().persistent().extend_ttl(&balance_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        // Store updated state
        env.storage().instance().set(&Symbol::new(&env, "state"), &state);

        // Emit burn event via shared schema
        shared_events::emit_burn(&env, &from, amount);

        Ok(())
    }

    /// Approve allowance for spender
    pub fn approve(
        env: Env,
        owner: Address,
        spender: Address,
        amount: i128,
    ) -> Result<(), TokenError> {
        owner.require_auth();

        if amount < 0 {
            return Err(TokenError::InvalidAmount);
        }

        let allowance = Allowance {
            amount,
            spender: spender.clone(),
        };
        let allowance_key = Symbol::new(&env, &format!("allowance_{:?}_{:?}", owner, spender));
        env.storage().persistent().set(
            &allowance_key,
            &allowance,
        );
        env.storage().persistent().extend_ttl(&allowance_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        shared_events::emit_approve(&env, &owner, &spender, amount);

        Ok(())
    }

    /// Transfer tokens via allowance
    pub fn transfer_from(
        env: Env,
        spender: Address,
        from: Address,
        to: Address,
        amount: i128,
    ) -> Result<(), TokenError> {
        spender.require_auth();

        // Validate amount
        if amount <= 0 {
            return Err(TokenError::InvalidAmount);
        }

        // Get and update allowance with checked_sub
        let allowance_key = Symbol::new(&env, &format!("allowance_{:?}_{:?}", from, spender));
        let mut allowance: Allowance = env.storage().persistent().get(&allowance_key)
            .ok_or(TokenError::InsufficientAllowance)?;

        let new_allowance = allowance.amount
            .checked_sub(amount)
            .ok_or(TokenError::InsufficientAllowance)?;
        allowance.amount = new_allowance;
        env.storage().persistent().set(&allowance_key, &allowance);
        env.storage().persistent().extend_ttl(&allowance_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        // Perform transfer with checked operations
        let from_balance = Self::get_balance_internal(&env, &from)?;
        let to_balance = Self::get_balance_internal(&env, &to)?;

        let new_from_balance = from_balance
            .checked_sub(amount)
            .ok_or(TokenError::InsufficientBalance)?;
        let new_to_balance = to_balance
            .checked_add(amount)
            .ok_or(TokenError::ArithmeticError)?;

        let from_balance_obj = Balance {
            amount: new_from_balance,
            last_updated: env.ledger().timestamp(),
        };
        let to_balance_obj = Balance {
            amount: new_to_balance,
            last_updated: env.ledger().timestamp(),
        };

        let from_bal_key = Symbol::new(&env, &format!("balance_{:?}", from));
        let to_bal_key = Symbol::new(&env, &format!("balance_{:?}", to));
        env.storage().persistent().set(&from_bal_key, &from_balance_obj);
        env.storage().persistent().extend_ttl(&from_bal_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        env.storage().persistent().set(&to_bal_key, &to_balance_obj);
        env.storage().persistent().extend_ttl(&to_bal_key, TTL_THRESHOLD, TTL_EXTEND_TO);

        shared_events::emit_transfer_from(&env, &spender, &from, &to, amount);

        Ok(())
    }

    // ============================================
    // # View Functions
    // ============================================

    /// Get balance of an account with error handling
    pub fn balance(env: Env, account: Address) -> Result<i128, TokenError> {
        Self::get_balance_internal(&env, &account)
    }

    /// Get total supply with error handling
    pub fn total_supply(env: Env) -> Result<i128, TokenError> {
        let state: TokenState = env.storage().instance().get(&Symbol::new(&env, "state"))
            .ok_or(TokenError::ArithmeticError)?;
        Ok(state.total_supply)
    }

    /// Get allowance
    pub fn allowance(env: Env, owner: Address, spender: Address) -> Result<i128, TokenError> {
        let key = Symbol::new(&env, &format!("allowance_{:?}_{:?}", owner, spender));
        let allowance: Allowance = env.storage().persistent().get(&key)
            .ok_or(TokenError::ArithmeticError)?;
        Ok(allowance.amount)
    }

    /// Get token state
    pub fn get_state(env: Env) -> Result<TokenState, TokenError> {
        let state: TokenState = env.storage().instance().get(&Symbol::new(&env, "state"))
            .ok_or(TokenError::ArithmeticError)?;
        Ok(state)
    }

    /// Get balance as Balance struct
    pub fn get_balance_struct(env: Env, account: Address) -> Result<Balance, TokenError> {
        let key = Symbol::new(&env, &format!("balance_{:?}", account));
        let balance: Balance = env.storage().persistent().get(&key)
            .unwrap_or(Balance {
                amount: 0,
                last_updated: env.ledger().timestamp(),
            });
        Ok(balance)
    }

    // ============================================
    // # Internal Helper Functions
    // ============================================

    /// Internal function to get balance with error handling
    fn get_balance_internal(env: &Env, account: &Address) -> Result<i128, TokenError> {
        let key = Symbol::new(env, &format!("balance_{:?}", account));
        let balance: Balance = env.storage().persistent().get(&key)
            .unwrap_or(Balance {
                amount: 0,
                last_updated: env.ledger().timestamp(),
            });
        Ok(balance.amount)
    }

}

// ============================================
// # Tests
// ============================================

#[cfg(test)]
mod test;

#[cfg(test)]
mod invariant_proptests;
