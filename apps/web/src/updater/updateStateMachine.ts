import type { UpdateState } from './types';

export class InvalidStateTransitionError extends Error {
  constructor(public from: UpdateState, public to: UpdateState) {
    super(`Invalid update state transition from "${from}" to "${to}".`);
    this.name = 'InvalidStateTransitionError';
  }
}

export const ALLOWED_TRANSITIONS: Record<UpdateState, readonly UpdateState[]> = {
  idle: ['checking', 'no_update'],
  no_update: ['checking', 'idle'],
  checking: ['available', 'skipped', 'idle', 'no_update', 'failed'],
  available: ['downloading', 'skipped', 'checking', 'idle', 'no_update'],
  skipped: ['checking', 'available', 'idle', 'no_update'],
  downloading: ['download_paused', 'download_failed', 'verifying', 'failed', 'idle', 'no_update'],
  download_paused: ['downloading', 'download_failed', 'idle', 'no_update', 'failed'],
  download_failed: ['downloading', 'idle', 'no_update', 'failed'],
  verifying: ['verified', 'preparing', 'staged', 'failed'],
  verified: ['staged', 'preparing', 'waiting_for_install', 'failed'],
  preparing: ['staged', 'waiting_for_install', 'backing_up', 'installing', 'restarting', 'failed'],
  staged: ['waiting_for_install', 'preparing', 'installing', 'restarting', 'idle', 'no_update', 'checking'],
  waiting_for_install: ['preparing', 'installing', 'restarting', 'staged', 'idle', 'no_update'],
  backing_up: ['installing', 'rollback_required', 'failed'],
  installing: ['restarting', 'health_check', 'health_checking', 'rolling_back', 'rollback_required', 'failed'],
  restarting: ['health_check', 'health_checking', 'rolling_back', 'rollback_required', 'failed'],
  health_check: ['completed', 'rolling_back', 'rollback_required', 'failed'],
  health_checking: ['completed', 'rolling_back', 'rollback_required', 'failed'],
  completed: ['idle', 'no_update', 'checking'],
  rollback_required: ['rolling_back', 'rolled_back', 'failed'],
  rolling_back: ['rolled_back', 'failed'],
  rolled_back: ['idle', 'no_update', 'checking'],
  failed: ['idle', 'no_update', 'checking', 'downloading', 'rolling_back', 'rollback_required'],
};

export class UpdateStateMachine {
  private currentState: UpdateState;
  private listeners: Array<(from: UpdateState, to: UpdateState, context?: unknown) => void> = [];

  constructor(initialState: UpdateState = 'idle') {
    this.currentState = initialState;
  }

  public getState(): UpdateState {
    return this.currentState;
  }

  public canTransitionTo(nextState: UpdateState): boolean {
    const allowed = ALLOWED_TRANSITIONS[this.currentState];
    return allowed ? allowed.includes(nextState) : false;
  }

  public transitionTo(nextState: UpdateState, context?: unknown): UpdateState {
    if (!this.canTransitionTo(nextState)) {
      throw new InvalidStateTransitionError(this.currentState, nextState);
    }

    const previousState = this.currentState;
    this.currentState = nextState;

    for (const listener of this.listeners) {
      try {
        listener(previousState, nextState, context);
      } catch (err) {
        console.error('[UpdateStateMachine] Listener error:', err);
      }
    }

    return this.currentState;
  }

  public reset(toState: UpdateState = 'idle'): void {
    const previousState = this.currentState;
    this.currentState = toState;
    for (const listener of this.listeners) {
      try {
        listener(previousState, toState, { reset: true });
      } catch (err) {
        console.error('[UpdateStateMachine] Reset listener error:', err);
      }
    }
  }

  public onTransition(listener: (from: UpdateState, to: UpdateState, context?: unknown) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }
}
