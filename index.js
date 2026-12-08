/**
 * @aico/dsh-doc-find — node half.
 *
 * Pure UI plugin: the browser half ships through `exports["./client"]` and is
 * discovered from the `dsh.client` declaration in package.json. This inert
 * apply exists so the plugin can be mounted in the host cordis tree.
 */

export const name = "@aico/dsh-doc-find";

/** Host plugin body — no host-side behaviour for this surface plugin. */
export function apply() {}
