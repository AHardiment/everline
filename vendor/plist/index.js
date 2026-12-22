// @electron/packager, @electron/osx-sign and @electron/universal import the
// default export of `plist`. plist 5+ is ESM with named exports only, and
// plist 3 (which had the default export) has a published security advisory.
// This shim gives them the fixed plist 6 parser with a default export again.
import * as plist from 'plist-real';

export const { parse, parseOpenStep, parseBinary, build, buildBinary, defaultBuildOperations, defaultParseOperations, createJsonReplacer, jsonReplacer } = plist;
export default plist;
