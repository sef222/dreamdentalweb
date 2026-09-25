import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import BackgroundUpdateIndicator from './BackgroundUpdateIndicator';

describe('BackgroundUpdateIndicator component', () => {
  const mockUpdate = {
    version: '1.4.0',
    size: 52428800,
  };

  it('renders nothing when status is idle', () => {
    const { container } = render(
      <BackgroundUpdateIndicator
        status={{ state: 'idle', availableUpdate: null }}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders downloading state with percentage and handles pause', () => {
    const onPause = vi.fn();
    const onOpen = vi.fn();

    render(
      <BackgroundUpdateIndicator
        status={{
          state: 'downloading',
          availableUpdate: mockUpdate,
          progress: { percentage: 42, bytesDownloaded: 20000000, totalBytes: 52428800 },
        }}
        onOpenModal={onOpen}
        onPause={onPause}
      />
    );

    expect(screen.getByTestId('background-update-downloading')).toBeInTheDocument();
    expect(screen.getByText(/42%/)).toBeInTheDocument();
    expect(screen.getByText(/v1\.4\.0/)).toBeInTheDocument();

    const pauseBtn = screen.getByTestId('pause-download-button');
    fireEvent.click(pauseBtn);
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();

    // Clicking container calls onOpenModal
    fireEvent.click(screen.getByTestId('background-update-downloading'));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('renders download_paused state and handles resume', () => {
    const onResume = vi.fn();

    render(
      <BackgroundUpdateIndicator
        status={{
          state: 'download_paused',
          availableUpdate: mockUpdate,
          progress: { percentage: 42, bytesDownloaded: 20000000, totalBytes: 52428800 },
        }}
        onResume={onResume}
      />
    );

    expect(screen.getByTestId('background-update-paused')).toBeInTheDocument();
    expect(screen.getByText(/paused/i)).toBeInTheDocument();

    const resumeBtn = screen.getByTestId('resume-download-button');
    fireEvent.click(resumeBtn);
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it('renders available state and remains visible even when notificationVisible is false', () => {
    render(
      <BackgroundUpdateIndicator
        status={{
          state: 'available',
          availableUpdate: mockUpdate,
          notificationVisible: false,
        }}
      />
    );

    expect(screen.getByTestId('background-update-available')).toBeInTheDocument();
    expect(screen.getByText(/Update Available v1\.4\.0/)).toBeInTheDocument();
  });

  it('renders staged ready state and remains visible even when notificationVisible is false', () => {
    render(
      <BackgroundUpdateIndicator
        status={{
          state: 'staged',
          stagedUpdate: { version: '1.4.0' },
          notificationVisible: false,
        }}
      />
    );

    expect(screen.getByTestId('background-update-staged')).toBeInTheDocument();
    expect(screen.getByText(/Install v1\.4\.0 \(Update Ready\)/)).toBeInTheDocument();
  });

  it('renders installing state correctly', () => {
    render(
      <BackgroundUpdateIndicator
        status={{
          state: 'installing',
          stagedUpdate: { version: '1.4.0' },
        }}
      />
    );

    expect(screen.getByTestId('background-update-installing')).toBeInTheDocument();
    expect(screen.getByText(/Closing for update\.\.\./)).toBeInTheDocument();
  });

  it('renders failed state correctly and hides when completed or skipped', () => {
    const { rerender, container } = render(
      <BackgroundUpdateIndicator
        status={{
          state: 'failed',
          stagedUpdate: { version: '1.4.0' },
        }}
      />
    );

    expect(screen.getByTestId('background-update-failed')).toBeInTheDocument();
    expect(screen.getByText(/Update Failed/)).toBeInTheDocument();

    rerender(
      <BackgroundUpdateIndicator
        status={{
          state: 'completed',
          availableUpdate: null,
        }}
      />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <BackgroundUpdateIndicator
        status={{
          state: 'skipped',
          availableUpdate: mockUpdate,
        }}
      />
    );
    expect(container.firstChild).toBeNull();
  });
});

