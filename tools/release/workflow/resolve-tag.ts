import { output, releaseTag, tagCommit } from './release.ts';

const tag = releaseTag();
tagCommit(tag);
output('release_tag', tag);
console.log(`Resolved existing tag ${tag}`);
