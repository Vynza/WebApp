import { createContext } from 'react';

export const Language = createContext<(en: string, id: string) => string>(en => en);
