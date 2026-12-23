import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { SummaryCards } from '../src/components/dashboard/SummaryCards';

describe('SummaryCards', () => {
  it('displays all seven infrastructure summary counters', () => {
    render(
      <MemoryRouter>
        <SummaryCards
          counts={{
            totalStacks: 3,
            totalContainers: 8,
            runningContainers: 7,
            stoppedContainers: 1,
            pausedContainers: 0,
            unhealthyContainers: 1,
            unassignedContainers: 2,
            totalNetworks: 4,
            totalVolumes: 5,
            totalImages: 9,
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Total Stacks')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Running Containers')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('Stopped Containers')).toBeInTheDocument();
    expect(screen.getByText('Unhealthy Containers')).toBeInTheDocument();
    expect(screen.getByText('Total Networks')).toBeInTheDocument();
    expect(screen.getByText('Total Volumes')).toBeInTheDocument();
    expect(screen.getByText('Total Images')).toBeInTheDocument();
  });
});
