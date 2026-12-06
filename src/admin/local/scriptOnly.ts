/** Something only the shop script can do; the app quietly asks the script instead (FB-05, D-169). */
export class ScriptOnly extends Error {
  constructor(what = 'This needs the shop script.') {
    super(what);
    this.name = 'ScriptOnly';
  }
}
