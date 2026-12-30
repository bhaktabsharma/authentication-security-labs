import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalogPath = path.join(__dirname, "..", "catalog.json");

/** @typedef {{id:string,category:string,difficulty:string,app:string,title:string,scenario:string,startPath:string,testAccounts:Array<{email:string,password:string|null,note?:string}>,objectives:string[],successCondition:string,statusEndpoint:string,resetEndpoint:string}} Challenge */

const catalog = JSON.parse(readFileSync(catalogPath, "utf-8"));

export const apps = catalog.apps;
export const categories = catalog.categories;
/** @type {Challenge[]} */
export const challenges = catalog.challenges;

export function getChallenge(id) {
  return challenges.find((c) => c.id === id);
}

export function getApp(id) {
  return apps.find((a) => a.id === id);
}
