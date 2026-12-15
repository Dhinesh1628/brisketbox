// React Three Fiber in the browser. (The phone version is in r3f.ts.)
import { Asset } from 'expo-asset';
import { useLoader } from '@react-three/fiber';
import { TextureLoader } from 'three';

export { Canvas, useFrame } from '@react-three/fiber';

const LOGO = Asset.fromModule(require('../../../assets/logo-dark.png')).uri;

/** The white-lettered logo, printed on the front of the box. */
export const useLogoTexture = () => useLoader(TextureLoader, LOGO);
