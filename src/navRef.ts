import { createNavigationContainerRef } from '@react-navigation/native';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const navRef = createNavigationContainerRef<any>();
export const navigate = (name: string, params?: object) => {
  if (navRef.isReady()) (navRef as unknown as { navigate: (n: string, p?: object) => void }).navigate(name, params);
};
