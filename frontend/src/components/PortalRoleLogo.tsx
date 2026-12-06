import React from 'react';
import { Bike, ShieldCheck } from 'lucide-react';

export type PortalRoleKind = 'admin' | 'butcher' | 'rider';

interface PortalRoleLogoProps {
  role?: string | null;
  portal: 'admin' | 'butcher' | 'rider';
  className?: string;
}

/**
 * Renders the role-appropriate emblem:
 * - Admin user viewing any portal -> Admin shield emblem
 * - Butcher / Partner user -> Butcher cleaver emblem (never scissors)
 * - Rider user -> Delivery bike emblem
 */
export const PortalRoleLogo: React.FC<PortalRoleLogoProps> = ({
  role,
  portal,
  className = 'w-5 h-5 text-white',
}) => {
  const effective: PortalRoleKind = role === 'admin' ? 'admin' : portal;

  if (effective === 'admin') {
    return <ShieldCheck className={className} aria-label="Admin role logo" />;
  }

  if (effective === 'rider') {
    return <Bike className={className} aria-label="Rider role logo" />;
  }

  // Butcher cleaver emblem (replaces scissors)
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-label="Butcher role logo"
    >
      {/* Cleaver blade */}
      <path d="M5 4h11a2 2 0 0 1 2 2v7a3 3 0 0 1-3 3H7a2 2 0 0 1-2-2V4Z" />
      {/* Handle */}
      <path d="M9 16v4a1.5 1.5 0 0 0 3 0v-4" />
      {/* Blade hang-hole */}
      <circle cx="14.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
};
