/** Marks a call that did not answer in time; treated like having no signal. */
export class TimedOut extends Error {}

/**
 * Gives up waiting on a call after `ms`. Without signal a lapsed sign-in is retried for half a minute before the
 * call even starts, and nobody should watch a spinner that long to learn they are offline.
 */
export function withTimeout<T>(call: Promise<T>, ms = 15_000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimedOut("No answer in time")), ms);
    call.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
