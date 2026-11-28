export interface RegionConfig {
  city: string;
  hubName: string;
  boxPrefix: string;
  state: string;
}

export const REGION_CONFIG: RegionConfig = {
  city: import.meta.env.VITE_CITY || 'Bengaluru',
  hubName: import.meta.env.VITE_HUB_NAME || 'Indiranagar Central Hub',
  boxPrefix: import.meta.env.VITE_BOX_PREFIX || 'BOX-BLR',
  state: import.meta.env.VITE_STATE || 'Karnataka'
};
