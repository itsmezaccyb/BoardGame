'use client';

import React from 'react';
import Link from 'next/link';

export interface SettingsOption {
  value: string;
  label: string;
}

interface GameSettingsPanelProps {
  children?: React.ReactNode;
  expansion?: string;
  onExpansionChange?: (expansion: string) => void;
  /** Expansions to offer. Defaults to the base Catan set. */
  expansionOptions?: SettingsOption[];
}

const DEFAULT_EXPANSION_OPTIONS: SettingsOption[] = [
  { value: 'classic', label: 'Classic' },
  { value: 'seafarers', label: 'Seafarers' },
];

export function GameSettingsPanel({
  children,
  expansion,
  onExpansionChange,
  expansionOptions = DEFAULT_EXPANSION_OPTIONS,
}: GameSettingsPanelProps) {
  return (
    <>
      {/* Transparent hover zone */}
      <div className="fixed right-0 top-[20px] bottom-[20px] w-[25vw] pointer-events-auto z-40 group">
        {/* Visible panel content */}
        <div className="h-full bg-white dark:bg-gray-800 rounded-l-lg shadow-2xl border-l border-t border-b border-gray-300 dark:border-gray-600 p-6 flex flex-col gap-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300 ease-in-out">
          {/* Home Button - Always at top */}
          <Link
            href="/"
            className="w-full px-6 py-3 rounded-lg font-semibold text-lg transition-colors bg-blue-600 text-white hover:bg-blue-700 text-center"
          >
            Home
          </Link>

          {/* Expansion Selector */}
          {onExpansionChange && (
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Expansion</label>
              <select
                value={expansion || expansionOptions[0]?.value}
                onChange={(e) => onExpansionChange(e.target.value)}
                className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-800 dark:placeholder-gray-500"
              >
                {expansionOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Game-specific settings */}
          {children && (
            <div className="flex flex-col gap-2">
              {children}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

