import gotify = require('gotify-sdk');

const c = new gotify.GotifyClient('https://push.example.com', { appToken: 'A1' });
const p: Promise<gotify.Message> = c.sendMessage({ message: 'hi' });
void p;
