// Compiled with lib ES2022 only and no @types/node: the .d.ts files must not need DOM globals.
import { GotifyClient, type ResponseLike } from 'gotify-sdk';

const c = new GotifyClient('https://push.example.com', {
  appToken: 'A1',
  fetch: async (): Promise<ResponseLike> => {
    throw new Error('x');
  },
});
void c.sendMessage({ message: 'hi' });
