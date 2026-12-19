use soroban_sdk::{contracttype, symbol_short, Address, Env, IntoVal, Val};

/// Storage keys for pausable contract state.
///
/// # Issue #1670: Pause/Emergency Stop Mechanism Consistency
///
/// This module provides a standardized pausable interface for all contracts.
/// All state-changing functions should call [`check_not_paused`] at the entry
/// point to enforce consistent pause semantics across the workspace.
#[contracttype]
pub enum DataKey {
    /// Boolean indicating current pause status.
    Paused,
    /// Timestamp (ledger seconds) when the pause was initiated.
    PauseTime,
    /// Timestamp (ledger seconds) for automatic unpause (timeout-based recovery).
    AutoUnpauseTime,
}

#[contracttype]
#[derive(Clone)]
pub struct PauseState {
    /// Current pause status.
    pub is_paused: bool,
    /// Timestamp (ledger seconds) when the pause was initiated.
    pub pause_time: u64,
    /// Timestamp (ledger seconds) for automatic unpause (timeout-based recovery).
    pub auto_unpause_time: u64,
}

/// Initialize pausable state if not already set.
///
/// # Issue #1670 Consistency
///
/// Must be called once during contract initialization to ensure the pausable
/// state exists. Can be safely called multiple times (idempotent).
pub fn initialize_pausable(env: &Env) {
    if !env.storage().instance().has(&DataKey::Paused) {
        env.storage().instance().set(&DataKey::Paused, &false);
    }
}

/// Pause the contract, preventing all state-changing operations.
///
/// # Issue #1670 Consistency
///
/// When paused, all calls to [`check_not_paused`] will panic. This provides
/// emergency stop functionality. The contract will auto-unpause after
/// `auto_unpause_ledgers` ledgers have passed (timeout-based recovery).
///
/// # Panics
/// - If the contract is already paused
/// - If the caller is not an admin (checked via `crate::access::require_admin`)
pub fn pause<K>(env: &Env, admin: &Address, admin_key: &K, auto_unpause_ledgers: u32)
where
    K: IntoVal<Env, Val>,
{
    crate::access::require_admin(env, admin, admin_key);
    
    let is_paused: bool = env
        .storage()
        .instance()
        .get(&DataKey::Paused)
        .unwrap_or(false);
    assert!(!is_paused, "Already paused");

    let current_time = env.ledger().timestamp();
    let auto_unpause_time = current_time + (auto_unpause_ledgers as u64 * 5); // ~5 sec per ledger

    env.storage().instance().set(&DataKey::Paused, &true);
    env.storage()
        .instance()
        .set(&DataKey::PauseTime, &current_time);
    env.storage()
        .instance()
        .set(&DataKey::AutoUnpauseTime, &auto_unpause_time);

    env.events().publish(
        (symbol_short!("pause"), symbol_short!("paused")),
        (current_time, auto_unpause_time),
    );
}

/// Unpause the contract, allowing state-changing operations to resume.
///
/// # Issue #1670 Consistency
///
/// Only an admin can manually unpause the contract. The contract can also
/// auto-unpause after the timeout set during [`pause`].
///
/// # Panics
/// - If the contract is not paused
/// - If the caller is not an admin (checked via `crate::access::require_admin`)
pub fn unpause<K>(env: &Env, admin: &Address, admin_key: &K)
where
    K: IntoVal<Env, Val>,
{
    crate::access::require_admin(env, admin, admin_key);

    let is_paused: bool = env
        .storage()
        .instance()
        .get(&DataKey::Paused)
        .unwrap_or(false);
    assert!(is_paused, "Not paused");

    env.storage().instance().set(&DataKey::Paused, &false);

    env.events().publish(
        (symbol_short!("pause"), symbol_short!("unpaused")),
        env.ledger().timestamp(),
    );
}

/// Enforce that the contract is not paused.
///
/// # Issue #1670 Consistency
///
/// **This function must be called at the entry point of every state-changing
/// function** to ensure consistent pause enforcement across all contracts.
///
/// If paused and the auto-unpause timeout has passed, automatically unpauses
/// the contract (timeout-based recovery).
///
/// # Panics
/// - If the contract is paused and auto-unpause timeout has not passed
pub fn check_not_paused(env: &Env) {
    let is_paused: bool = env
        .storage()
        .instance()
        .get(&DataKey::Paused)
        .unwrap_or(false);

    if is_paused {
        let auto_unpause_time: u64 = env
            .storage()
            .instance()
            .get(&DataKey::AutoUnpauseTime)
            .unwrap_or(0);

        if env.ledger().timestamp() >= auto_unpause_time {
            // Auto-unpause
            env.storage().instance().set(&DataKey::Paused, &false);
            env.events().publish(
                (symbol_short!("pause"), symbol_short!("auto_un")),
                env.ledger().timestamp(),
            );
        } else {
            panic!("Contract is paused");
        }
    }
}

/// Query whether the contract is currently paused.
pub fn is_paused(env: &Env) -> bool {
    env.storage()
        .instance()
        .get(&DataKey::Paused)
        .unwrap_or(false)
}

/// Retrieve the current pause state (status, pause time, auto-unpause time).
pub fn get_pause_state(env: &Env) -> PauseState {
    let is_paused = env
        .storage()
        .instance()
        .get(&DataKey::Paused)
        .unwrap_or(false);
    let pause_time = env
        .storage()
        .instance()
        .get(&DataKey::PauseTime)
        .unwrap_or(0);
    let auto_unpause_time = env
        .storage()
        .instance()
        .get(&DataKey::AutoUnpauseTime)
        .unwrap_or(0);

    PauseState {
        is_paused,
        pause_time,
        auto_unpause_time,
    }
}
