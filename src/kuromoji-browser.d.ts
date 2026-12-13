// The browser build has the same interface as the package's main entry.
declare module "kuromoji/build/kuromoji.js" {
  import * as kuromoji from "kuromoji";
  export default kuromoji;
}
