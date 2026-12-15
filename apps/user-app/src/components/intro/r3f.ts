// React Three Fiber for the phone. (The browser version is in r3f.web.ts.)
import { useLoader } from '@react-three/fiber/native';
import { TextureLoader } from 'three';

export { Canvas, useFrame } from '@react-three/fiber/native';

/** The white-lettered logo, printed on the front of the box. */
export const useLogoTexture = () => useLoader(TextureLoader, require('../../../assets/logo-dark.png'));
