import { useEffect } from 'react';
import { Platform } from 'react-native';

// iOS 26+ installed web apps fade whatever runs under the clock into the page background colour.
// The page background is kept the colour at the top of the screen, so that fade blends in instead of
// showing a pale band. The previous colour comes back when the screen (a modal, onboarding) goes away.
export default function useTopColor(color) {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const style = document.documentElement.style;
    const prev = style.backgroundColor;
    style.backgroundColor = color;
    return () => {
      style.backgroundColor = prev;
    };
  }, [color]);
}
