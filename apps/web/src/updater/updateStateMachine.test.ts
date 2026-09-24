import { describe, it, expect, vi } from 'vitest';
import {
  UpdateStateMachine,
  InvalidStateTransitionError,
} from './updateStateMachine';

describe('Update State Machine', () => {
  it('initializes in idle state by default', () => {
    const sm = new UpdateStateMachine();
    expect(sm.getState()).toBe('idle');
  });

  it('allows complete happy-path transition sequence', () => {
    const sm = new UpdateStateMachine();

    expect(sm.transitionTo('checking')).toBe('checking');
    expect(sm.transitionTo('available')).toBe('available');
    expect(sm.transitionTo('downloading')).toBe('downloading');
    expect(sm.transitionTo('verifying')).toBe('verifying');
    expect(sm.transitionTo('preparing')).toBe('preparing');
    expect(sm.transitionTo('backing_up')).toBe('backing_up');
    expect(sm.transitionTo('installing')).toBe('installing');
    expect(sm.transitionTo('restarting')).toBe('restarting');
    expect(sm.transitionTo('health_check')).toBe('health_check');
    expect(sm.transitionTo('completed')).toBe('completed');
  });

  it('supports skip flow and re-checking', () => {
    const sm = new UpdateStateMachine();
    sm.transitionTo('checking');
    sm.transitionTo('available');
    sm.transitionTo('skipped');
    expect(sm.getState()).toBe('skipped');

    sm.transitionTo('checking');
    expect(sm.getState()).toBe('checking');
  });

  it('supports rollback flow from health_check', () => {
    const sm = new UpdateStateMachine('health_check');
    expect(sm.transitionTo('rolling_back')).toBe('rolling_back');
    expect(sm.transitionTo('rolled_back')).toBe('rolled_back');
    expect(sm.transitionTo('idle')).toBe('idle');
  });

  it('throws InvalidStateTransitionError on disallowed transitions', () => {
    const sm = new UpdateStateMachine('idle');

    // Cannot jump from idle directly to installing or completed
    expect(() => sm.transitionTo('installing')).toThrowError(InvalidStateTransitionError);
    expect(() => sm.transitionTo('completed')).toThrowError(InvalidStateTransitionError);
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
