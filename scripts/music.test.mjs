// A song with the gift (a YouTube link, or the sender's own song file in their Google Drive) and video clips with the
// photos: links read the way people paste them, gifts carry only IDs, and big files go to Drive in Google's resumable way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSongFile, driveMediaUrl, readYoutubeLink, shownMusic, songName, validateMusic, youtubeEmbedUrl } from '../lib/music.ts';
import { decodeGift, encodeGift, validateGift } from '../lib/gift.ts';
import { shownPhotos, validateCollage, VIDEOS_MAX } from '../lib/collage.ts';
import * as drive from '../lib/drive.ts';

const ID = 'dQw4w9WgXcQ';

test('YouTube links read the way people paste them, with where the song starts', () => {
  for (const link of [`https://www.youtube.com/watch?v=${ID}`, `youtube.com/watch?v=${ID}&list=PL123`, `https://youtu.be/${ID}`, `https://youtu.be/${ID}?si=abc`,
    `https://m.youtube.com/watch?v=${ID}`, `https://music.youtube.com/watch?v=${ID}&feature=share`, `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/embed/${ID}`, `https://www.youtube.com/live/${ID}?feature=shared`, `  https://youtu.be/${ID}  `, ID])
    assert.deepEqual(readYoutubeLink(link), { id: ID, start: 0 }, link);
  assert.equal(readYoutubeLink(`https://youtu.be/${ID}?t=90`).start, 90);
  assert.equal(readYoutubeLink(`https://www.youtube.com/watch?v=${ID}&t=1m30s`).start, 90);
  assert.equal(readYoutubeLink(`https://www.youtube.com/watch?v=${ID}#t=1h2m3s`).start, 3723);
  assert.equal(readYoutubeLink(`https://www.youtube.com/embed/${ID}?start=45`).start, 45);
  for (const bad of ['', 'hello there', 'https://vimeo.com/123456', 'https://www.youtube.com/watch?v=short', 'https://evil.example/watch?v=' + ID, 'https://www.youtube.com/@someone', 'javascript:alert(1)'])
    assert.equal(readYoutubeLink(bad), null, bad);
});

test('a gift carries only the song\'s ID and a short name, and nothing else gets through', () => {
  assert.deepEqual(validateMusic({ youtube: ID, start: 30, title: '  Our song  ' }), { youtube: ID, start: 30, title: 'Our song' });
  assert.deepEqual(validateMusic({ youtube: ID, start: 0 }), { youtube: ID });
  assert.deepEqual(validateMusic({ drive: '1AbCdEfGhIjKlMnOp', name: 'x'.repeat(300) }), { drive: '1AbCdEfGhIjKlMnOp', name: 'x'.repeat(100) });
  for (const bad of [null, 'song', {}, { youtube: 'nope' }, { youtube: ID, start: -1 }, { youtube: ID, start: 1.5 }, { youtube: ID, drive: '1AbCdEfGhIjKlMnOp' },
    { drive: '../etc/passwd' }, { drive: 'https://drive.google.com/x' }])
    assert.throws(() => validateMusic(bad), /song/, JSON.stringify(bad));
  const gift = { version: 1, gift: 'roses', mood: 'I love you', to: 'Bea', from: 'Migs', message: 'Hi', music: { youtube: ID, title: 'Our song' } };
  assert.deepEqual(decodeGift(encodeGift(gift)).music, { youtube: ID, title: 'Our song' });
  assert.equal(validateGift({ ...gift, music: undefined }).music, undefined);
  assert.throws(() => validateGift({ ...gift, music: { youtube: '<script>' } }));
});

test('a song plays from Drive\'s own address, or YouTube\'s player without its tracking cookies', () => {
  assert.deepEqual(shownMusic({ drive: '1AbCdEfGhIjKlMnOp', name: 'Us' }), { kind: 'file', url: driveMediaUrl('1AbCdEfGhIjKlMnOp'), backup: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/preview', name: 'Us' });
  assert.match(driveMediaUrl('1AbCdEfGhIjKlMnOp'), /^https:\/\/drive\.usercontent\.google\.com\/download\?id=1AbCdEfGhIjKlMnOp&export=download$/);
  const embed = new URL(youtubeEmbedUrl(ID, { start: 12, autoplay: true }));
  assert.equal(embed.hostname, 'www.youtube-nocookie.com');
  assert.equal(embed.searchParams.get('start'), '12');
  assert.equal(embed.searchParams.get('autoplay'), '1');
  assert.equal(embed.searchParams.get('enablejsapi'), '1');
  assert.equal(songName('my_song - final.mp3'), 'my song - final');
  assert.doesNotThrow(() => checkSongFile({ name: 'a.mp3', type: 'audio/mpeg', size: 5e6 }));
  assert.doesNotThrow(() => checkSongFile({ name: 'a.m4a', type: '', size: 5e6 }));
  assert.throws(() => checkSongFile({ name: 'a.mp3', type: 'audio/mpeg', size: 30 * 1024 * 1024 }), /too large/);
  assert.throws(() => checkSongFile({ name: 'a.exe', type: 'application/x-msdownload', size: 5 }), /isn’t a song/);
});

test('video clips ride with the photos: their first frame shows in 3D, the clip plays from Drive, at most a few a gift', () => {
  const photo = i => ({ src: `1photo${i}abcdefgh`, ratio: 1.78, video: `1video${i}abcdefgh` });
  const collage = validateCollage({ layout: 'tucked', photos: [photo(1), { src: '1plainabcdefgh' }] });
  assert.equal(collage.photos[0].video, '1video1abcdefgh');
  assert.equal(collage.photos[1].video, undefined);
  const shown = shownPhotos(collage);
  assert.equal(shown[0].video, driveMediaUrl('1video1abcdefgh'));
  assert.match(shown[0].videoBackup, /\/file\/d\/1video1abcdefgh\/preview$/);
  assert.equal(shown[1].video, undefined);
  assert.throws(() => validateCollage({ layout: 'tucked', photos: Array.from({ length: VIDEOS_MAX + 1 }, (_, i) => photo(i)) }), /videos/);
  assert.throws(() => validateCollage({ layout: 'tucked', photos: [{ src: '1photoabcdefgh', video: 'https://x.example/v.mp4' }] }));
});

/** A pretend Drive that also takes resumable uploads (a session, then the file at the address it gives). */
function fakeDrive() {
  const calls = [];
  let n = 0;
  const reply = (status, body, headers = {}) => ({ ok: status < 300, status, json: async () => body, headers: new Headers(headers) });
  const fetcher = async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers ?? {}, body: init.body });
    if (url.includes('/files?q=')) return reply(200, { files: [] });
    if (url.includes('uploadType=resumable')) return reply(200, {}, { Location: `https://www.googleapis.com/upload/session/${++n}` });
    if (url.includes('/upload/session/')) return reply(200, { id: `big${++n}` });
    if (url.includes('uploadType=multipart')) return reply(200, { id: `file${++n}` });
    if (url.includes('/permissions')) return reply(200, { id: 'anyoneWithLink' });
    if (url.endsWith('/files?fields=id')) return reply(200, { id: `folder${++n}` });
    return reply(404, {});
  };
  return { calls, fetcher };
}

test('songs and video clips go to the same Drive folder as the photos, big files in Google\'s resumable way', async () => {
  drive.__setDriveToken('token-1');
  const { calls, fetcher } = fakeDrive();
  const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
  const clip = new Blob([new Uint8Array(5 * 1024 * 1024)], { type: 'video/mp4' });
  const saved = new Map();
  await drive.saveToDrive([{ key: 'v', scene: jpeg(), full: jpeg(), video: clip }], { title: 'For Bea', onSaved: (k, ids) => saved.set(k, ids) }, fetcher);
  const song = await drive.saveSongToDrive(new Blob([new Uint8Array(1000)], { type: 'audio/mpeg' }), { title: 'For Bea', fileName: 'Our/song.mp3' }, fetcher);
  assert.match(saved.get('v').video, /^big/);
  assert.match(song, /^file/);
  assert.equal(calls.filter(c => c.url.endsWith('/files?fields=id')).length, 2, 'one root folder and one gift folder, shared by the song');
  const session = calls.find(c => c.url.includes('uploadType=resumable'));
  assert.equal(session.headers['X-Upload-Content-Type'], 'video/mp4');
  assert.equal(session.headers['X-Upload-Content-Length'], String(clip.size));
  assert.equal(session.headers.Authorization, 'Bearer token-1');
  assert.deepEqual(JSON.parse(session.body).name, '01-video.mp4');
  assert.equal(calls.find(c => c.url.includes('/upload/session/')).method, 'PUT');
  const songMeta = calls.filter(c => c.url.includes('uploadType=multipart')).map(c => c.body).at(-1);
  assert.match(await songMeta.text(), /"name":"Our song\.mp3"/);
  assert.equal(calls.filter(c => c.url.includes('/permissions')).length, 4, 'every file is shared by link only');
  drive.__setDriveToken(null);
});
