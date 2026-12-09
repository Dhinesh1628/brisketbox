import { useSyncExternalStore } from 'react';
import { Download } from 'lucide-react';
import { subscribe, canOfferInstall, getInstallOffer, wasInstalledThisSession, startInstall } from '../utils/pwa';

// Always-available "Install app" row for the phone menu, so installing never depends on the banner
// (which can be paused with "Not now"). Shown only where installing is possible.
export function InstallMenuItem({ onDone }: { onDone: () => void }) {
  useSyncExternalStore(subscribe, () => `${getInstallOffer() ? 'o' : 'n'}${wasInstalledThisSession() ? 'i' : ''}`, () => '');
  if (!canOfferInstall()) return null;
  return (
    <button
      type="button"
      data-testid="menu-install-app"
      onClick={() => { onDone(); void startInstall(); }}
      className="w-full min-h-[44px] flex items-center gap-2 px-2.5 rounded-xl bg-[#d11243] text-white text-left font-bold cursor-pointer"
    >
      <Download className="w-4 h-4" aria-hidden="true" /> Install app
    </button>
  );
}
