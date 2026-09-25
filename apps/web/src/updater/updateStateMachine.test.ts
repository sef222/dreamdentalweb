import { describe, it, expect, vi } from 'vitest';
import {
  UpdateStateMachine,
  InvalidStateTransitionError,
  ALLOWED_TRANSITIONS,
} from './updateStateMachine';
import type { UpdateState } from './types';

describe('Update State Machine', () => {
  it('initializes in idle state by default', () => {
    const sm = new UpdateStateMachine();
    expect(sm.getState()).toBe('idle');
  });

  it('allows complete happy-path transition sequence including downloaded state', () => {
    const sm = new UpdateStateMachine();

    expect(sm.transitionTo('checking')).toBe('checking');
    expect(sm.transitionTo('available')).toBe('available');
    expect(sm.transitionTo('downloading')).toBe('downloading');
    expect(sm.transitionTo('downloaded')).toBe('downloaded');
    expect(sm.transitionTo('verifying')).toBe('verifying');
    expect(sm.transitionTo('preparing')).toBe('preparing');
    expect(sm.transitionTo('backing_up')).toBe('backing_up');
    expect(sm.transitionTo('installing')).toBe('installing');
    expect(sm.transitionTo('restarting')).toBe('restarting');
    expect(sm.transitionTo('health_check')).toBe('health_check');
    expect(sm.transitionTo('completed')).toBe('completed');
  });

  it('supports skip flow, re-checking, and direct transition from skipped to available or downloading', () => {
    const sm = new UpdateStateMachine();
    sm.transitionTo('checking');
    sm.transitionTo('available');
    sm.transitionTo('skipped');
    expect(sm.getState()).toBe('skipped');

    // Can transition from skipped to available when newer update appears
    expect(sm.canTransitionTo('available')).toBe(true);
    sm.transitionTo('available');
    sm.transitionTo('skipped');

    // Can transition directly from skipped to downloading when user requests download
    expect(sm.canTransitionTo('downloading')).toBe(true);
    expect(sm.transitionTo('downloading')).toBe('downloading');
  });

  it('ensures every OTA state has a recoverable path and cannot permanently trap the application', () => {
    const requiredRecoverableStates: UpdateState[] = [
      'available',
      'downloading',
      'downloaded',
      'verifying',
      'staged',
      'installing',
      'restarting',
      'health_check',
      'completed',
      'failed',
      'skipped',
    ];

    for (const state of requiredRecoverableStates) {
      const allowed = ALLOWED_TRANSITIONS[state];
      expect(allowed, `State "${state}" must have defined transitions`).toBeDefined();
      expect(allowed.length, `State "${state}" must not be a dead-end`).toBeGreaterThan(0);

      // Every state must be able to reach either 'idle', 'checking', 'available', 'downloading', or 'failed' (and 'failed' can reach 'idle'/'checking'/'downloading'/'installing')
      const canRecover =
        allowed.includes('idle') ||
        allowed.includes('checking') ||
        allowed.includes('available') ||
        allowed.includes('downloading') ||
        allowed.includes('failed');
      expect(canRecover, `State "${state}" must have a recovery transition`).toBe(true);
    }
  });

  it('supports rollback flow from health_check and recovery back to staged or checking', () => {
    const sm = new UpdateStateMachine('health_check');
    expect(sm.transitionTo('rolling_back')).toBe('rolling_back');
    expect(sm.transitionTo('rolled_back')).toBe('rolled_back');
    expect(sm.transitionTo('staged')).toBe('staged');
  });

  it('throws InvalidStateTransitionError on disallowed transitions', () => {
    const sm = new UpdateStateMachine('idle');

    // Cannot jump from idle directly to installing or verifying
    expect(() => sm.transitionTo('installing')).toThrowError(InvalidStateTransitionError);
    expect(() => sm.transitionTo('verifying')).toThrowError(InvalidStateTransitionError);

    // Can transition to checking
    sm.transitionTo('checking');

    // Cannot jump from checking to installing
    expect(() => sm.transitionTo('installing')).toThrowError(InvalidStateTransitionError);
  });

  it('notifies transition listeners on each step', () => {
    const sm = new UpdateStateMachine('idle');
    const listener = vi.fn();
    const unsubscribe = sm.onTransition(listener);

    sm.transitionTo('checking');
    expect(listener).toHaveBeenCalledWith('idle', 'checking', undefined);

    sm.transitionTo('available');
    expect(listener).toHaveBeenCalledWith('checking', 'available', undefined);

    unsubscribe();
    sm.transitionTo('downloading');
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

