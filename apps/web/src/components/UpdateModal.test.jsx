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
    expect(screen.getByText('Download in background')).toBeInTheDocument();
    expect(screen.queryByText('Update now')).not.toBeInTheDocument();
  });

  it('triggers onDownloadBackground or onUpdate when Download in background is clicked', () => {
    const onDownloadBackground = vi.fn();
    render(
      <UpdateModal
        status={defaultStatus}
        isOpen={true}
        onDownloadBackground={onDownloadBackground}
        onSkip={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText('Download in background'));
    expect(onDownloadBackground).toHaveBeenCalledTimes(1);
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

  it('prompts safety confirmation dialog before launching updater & closing DreamDental', () => {
    const onApply = vi.fn();
    const stagedStatus = {
      ...defaultStatus,
      state: 'staged',
      stagedUpdate: {
        ...mockManifest,
        stagedAt: Date.now(),
      },
    };

    render(
      <UpdateModal
        status={stagedStatus}
        isOpen={true}
        onApply={onApply}
      />
    );

    // Initial staged view has Install Now button
    const installBtn = screen.getByTestId('modal-restart-install-btn');
    expect(installBtn.textContent).toContain('Install Now');
    fireEvent.click(installBtn);

    // Must NOT immediately call onApply
    expect(onApply).not.toHaveBeenCalled();

    // Must show safety confirmation dialog
    expect(screen.getByText('Confirm Update Installation')).toBeInTheDocument();
    expect(
      screen.getByText(
        'DreamDental will close and launch the standalone Updater to install the update and reopen automatically.'
      )
    ).toBeInTheDocument();

    // Confirming installation
    const confirmBtns = screen.getAllByText('Install Now');
    fireEvent.click(confirmBtns[confirmBtns.length - 1]);
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it('closes modal without scheduling deferred restart when Later is clicked', () => {
    const onClose = vi.fn();
    const stagedStatus = {
      ...defaultStatus,
      state: 'staged',
      stagedUpdate: {
        ...mockManifest,
        stagedAt: Date.now(),
      },
    };

    render(
      <UpdateModal
        status={stagedStatus}
        isOpen={true}
        onClose={onClose}
      />
    );

    expect(screen.queryByText(/Install on restart/i)).not.toBeInTheDocument();
    const laterBtn = screen.getByText('Later');
    fireEvent.click(laterBtn);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('reopens modal when isOpen transitions from false to true during background staged or downloading state after dismissal', () => {
    const stagedBackgroundStatus = {
      ...defaultStatus,
      state: 'staged',
      mode: 'background',
      stagedUpdate: {
        ...mockManifest,
        stagedAt: Date.now(),
      },
    };

    const { rerender } = render(
      <UpdateModal
        status={stagedBackgroundStatus}
        isOpen={true}
        onClose={vi.fn()}
      />
    );

    // User clicks Later to close modal
    fireEvent.click(screen.getByText('Later'));
    rerender(
      <UpdateModal
        status={stagedBackgroundStatus}
        isOpen={false}
        onClose={vi.fn()}
      />
    );
    expect(screen.queryByText(/DreamDental 1\.4\.0/)).not.toBeInTheDocument();

    // User clicks navbar BackgroundUpdateIndicator pill (isOpen becomes true)
    rerender(
      <UpdateModal
        status={stagedBackgroundStatus}
        isOpen={true}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText(/DreamDental 1\.4\.0/)).toBeInTheDocument();
  });
});



