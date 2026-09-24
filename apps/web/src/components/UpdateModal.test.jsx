import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import UpdateModal from './UpdateModal';

describe('UpdateModal component', () => {
  const mockManifest = {
    version: '1.4.0',
    channel: 'stable',
    mandatory: false,
    minimumVersion: '1.1.0',
    releaseDate: '2026-09-22',
    downloadUrl: 'https://github.com/sef222/dreamdental-releases-ota/releases/download/v1.4.0/DreamDental-v1.4.0.zip',
    sha256: 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
    size: 52428800, // 50 MB
    releaseNotes: {
      new: ['Treatment planning workflow.'],
      improved: ['Charting responsiveness.'],
      fixed: ['Sync issue.'],
      security: ['Path traversal protection.'],
    },
  };

  const defaultStatus = {
    state: 'available',
    currentVersion: '1.1.6',
    channel: 'stable',
    availableUpdate: mockManifest,
    progress: { bytesDownloaded: 0, totalBytes: 52428800, percentage: 0 },
    error: null,
    lastChecked: Date.now(),
    skippedVersion: null,
  };

  it('renders update modal with version and release notes', () => {
    render(
      <UpdateModal
        status={defaultStatus}
        isOpen={true}
        onUpdate={vi.fn()}
        onSkip={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByText(/DreamDental 1\.4\.0/)).toBeInTheDocument();
    expect(screen.getByText('50.0 MB')).toBeInTheDocument();
    expect(screen.getByText('Treatment planning workflow.')).toBeInTheDocument();
    expect(screen.getByText('Skip this version')).toBeInTheDocument();
    expect(screen.getByText('Update now')).toBeInTheDocument();
  });

  it('triggers onUpdate when Update now is clicked', () => {
    const onUpdate = vi.fn();
    render(
      <UpdateModal
        status={defaultStatus}
        isOpen={true}
        onUpdate={onUpdate}
        onSkip={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText('Update now'));
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it('triggers onSkip when Skip this version is clicked', () => {
    const onSkip = vi.fn();
    render(
      <UpdateModal
        status={defaultStatus}
        isOpen={true}
        onUpdate={vi.fn()}
        onSkip={onSkip}
        onCancel={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText('Skip this version'));
    expect(onSkip).toHaveBeenCalledWith('1.4.0');
  });

  it('hides the skip button if update is mandatory', () => {
    const mandatoryStatus = {
      ...defaultStatus,
      availableUpdate: {
        ...mockManifest,
        mandatory: true,
      },
    };

    render(
      <UpdateModal
        status={mandatoryStatus}
        isOpen={true}
        onUpdate={vi.fn()}
        onSkip={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect(screen.queryByText('Skip this version')).not.toBeInTheDocument();
    expect(screen.getByText('Mandatory')).toBeInTheDocument();
  });

  it('displays download progress bar during downloading state', () => {
    const downloadingStatus = {
      ...defaultStatus,
      state: 'downloading',
      progress: {
        bytesDownloaded: 26214400,
        totalBytes: 52428800,
        percentage: 50,
      },
    };

    render(
      <UpdateModal
        status={downloadingStatus}
        isOpen={true}
        onUpdate={vi.fn()}
        onSkip={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('Cancel')).toBeInTheDocument();
    expect(screen.getByText('Continue in background')).toBeInTheDocument();
  });

  it('prompts safety confirmation dialog before restart & install', () => {
    const onApply = vi.fn();
    const stagedStatus = {
      ...defaultStatus,
      state: 'staged',
      stagedUpdate: {
        ...mockManifest,
        stagedAt: Date.now(),
        installOnRestart: false,
      },
    };

    render(
      <UpdateModal
        status={stagedStatus}
        isOpen={true}
        onApply={onApply}
      />
    );

    // Initial staged view has restart button
    const restartBtn = screen.getByText('Restart & Install');
    fireEvent.click(restartBtn);

    // Must NOT immediately call onApply
    expect(onApply).not.toHaveBeenCalled();

    // Must show safety confirmation dialog
    expect(screen.getByText('Confirm Restart')).toBeInTheDocument();
    expect(
      screen.getByText(
        'DreamDental will briefly restart to install the update. Make sure any important changes are saved.'
      )
    ).toBeInTheDocument();

    // Confirming installation
    const confirmBtn = screen.getByText('Install update');
    fireEvent.click(confirmBtn);
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it('supports install on restart without forced interruption', () => {
    const onDefer = vi.fn();
    const onClose = vi.fn();
    const stagedStatus = {
      ...defaultStatus,
      state: 'staged',
      stagedUpdate: {
        ...mockManifest,
        stagedAt: Date.now(),
        installOnRestart: false,
      },
    };

    render(
      <UpdateModal
        status={stagedStatus}
        isOpen={true}
        onDefer={onDefer}
        onClose={onClose}
      />
    );

    const deferBtn = screen.getByText('Install on restart');
    fireEvent.click(deferBtn);

    expect(onDefer).toHaveBeenCalledWith(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

