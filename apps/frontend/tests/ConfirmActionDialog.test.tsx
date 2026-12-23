import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmActionDialog } from '../src/components/ui/ConfirmActionDialog';

describe('ConfirmActionDialog', () => {
  it('requires explicit confirmation before executing destructive container actions', () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <ConfirmActionDialog
        open={true}
        onOpenChange={onOpenChange}
        action="stop"
        containerName="core-postgres"
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByText('Stop Container')).toBeInTheDocument();
    expect(screen.getByText('core-postgres')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /confirm stop/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
