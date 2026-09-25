import type { UpdateState } from './types';

export class InvalidStateTransitionError extends Error {
  constructor(public from: UpdateState, public to: UpdateState) {
    super(`Invalid update state transition from "${from}" to "${to}".`);
    this.name = 'InvalidStateTransitionError';
  }
}

export const ALLOWED_TRANSITIONS: Record<UpdateState, readonly UpdateState[]> = {
  idle: ['checking', 'no_update', 'available', 'downloading', 'staged', 'completed', 'failed'],
  no_update: ['checking', 'idle', 'available', 'downloading', 'failed'],
  checking: ['available', 'skipped', 'idle', 'no_update', 'failed'],
  available: ['downloading', 'skipped', 'checking', 'idle', 'no_update', 'staged', 'failed'],
  skipped: ['checking', 'available', 'downloading', 'idle', 'no_update', 'failed'],
  downloading: ['downloaded', 'download_paused', 'download_failed', 'verifying', 'failed', 'idle', 'no_update'],
  downloaded: ['verifying', 'verified', 'preparing', 'staged', 'downloading', 'checking', 'idle', 'no_update', 'failed'],
  download_paused: ['downloading', 'download_failed', 'checking', 'available', 'idle', 'no_update', 'failed'],
  download_failed: ['downloading', 'checking', 'available', 'idle', 'no_update', 'failed'],
  verifying: ['verified', 'preparing', 'staged', 'idle', 'checking', 'downloading', 'failed'],
  verified: ['staged', 'preparing', 'installing', 'restarting', 'idle', 'checking', 'failed'],
  preparing: ['staged', 'backing_up', 'installing', 'restarting', 'idle', 'checking', 'failed'],
  staged: ['preparing', 'installing', 'restarting', 'completed', 'idle', 'no_update', 'checking', 'available', 'downloading', 'failed'],
  backing_up: ['installing', 'restarting', 'rollback_required', 'rolling_back', 'rolled_back', 'staged', 'idle', 'failed'],
  installing: ['restarting', 'health_check', 'health_checking', 'completed', 'rolling_back', 'rollback_required', 'rolled_back', 'staged', 'idle', 'checking', 'failed'],
  restarting: ['installing', 'health_check', 'health_checking', 'completed', 'rolling_back', 'rollback_required', 'rolled_back', 'staged', 'idle', 'checking', 'failed'],
  health_check: ['completed', 'rolling_back', 'rollback_required', 'rolled_back', 'staged', 'idle', 'checking', 'failed'],
  health_checking: ['completed', 'rolling_back', 'rollback_required', 'rolled_back', 'staged', 'idle', 'checking', 'failed'],
  completed: ['idle', 'no_update', 'checking', 'available', 'downloading', 'failed'],
  rollback_required: ['rolling_back', 'rolled_back', 'staged', 'idle', 'checking', 'failed'],
  rolling_back: ['rolled_back', 'staged', 'idle', 'checking', 'failed'],
  rolled_back: ['idle', 'no_update', 'checking', 'available', 'downloading', 'staged', 'failed'],
  failed: ['idle', 'no_update', 'checking', 'available', 'downloading', 'preparing', 'staged', 'installing', 'restarting', 'rolling_back', 'rollback_required'],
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
