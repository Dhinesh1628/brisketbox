import { MapPin } from 'lucide-react';
import { SERVICE_CITY_LIST } from '../utils/serviceArea';

/** Shown instead of the shop when the chosen location is outside the delivery area. */
export default function NoDeliveryNotice({ place, onChangeLocation }: { place: string; onChangeLocation: () => void }) {
  return (
    <div className="max-w-md mx-auto my-10 sm:my-16 bg-white dark:bg-slate-900 border border-neutral-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-3" role="status">
      <div className="w-12 h-12 mx-auto rounded-full bg-neutral-100 dark:bg-slate-800 flex items-center justify-center">
        <MapPin className="w-6 h-6 text-neutral-600 dark:text-neutral-300" />
      </div>
      <h1 className="text-lg font-bold text-neutral-900 dark:text-white">No delivery in this location</h1>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        We don't deliver to {place || 'this location'} yet. BrisketBox currently delivers only in <strong className="text-neutral-900 dark:text-white">{SERVICE_CITY_LIST}</strong>.
      </p>
      <button
        type="button"
        onClick={onChangeLocation}
        className="w-full py-3 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-sm font-bold cursor-pointer min-h-[44px]"
      >
        Change location
      </button>
    </div>
  );
}
