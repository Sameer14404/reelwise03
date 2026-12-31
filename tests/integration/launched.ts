/** The posts that would have been started in a process of their own. Each test file replaces `launch` with this. */
export const launched: string[] = [];
export const launchPost = (_owner: string, post: string) => void launched.push(post);
export const launchVideo = () => {};
