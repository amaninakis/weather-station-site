// Data sources the site reads on a schedule (every 5 minutes). Add your own: export { name, pull } and list it here.
// pull(env, sourceSettings) returns { ts: unix seconds, reading: {...metric fields} } or null when there is nothing new.
import * as wunderground from "./wunderground.js";
import * as ecowittCloud from "./ecowitt-cloud.js";
import * as ambient from "./ambient.js";
import * as weatherlink from "./weatherlink.js";

export const PULL = Object.fromEntries([wunderground, ecowittCloud, ambient, weatherlink].map((m) => [m.name, m]));
