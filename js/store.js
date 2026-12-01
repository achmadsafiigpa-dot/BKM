// Memilih penyimpanan: Firebase bila config terisi, selain itu mode demo (localStorage).
import { firebaseConfig } from "./config.js";

const useFirebase = !!(firebaseConfig.apiKey && firebaseConfig.projectId);
export const store = useFirebase
  ? (await import("./store-firebase.js")).store
  : (await import("./store-demo.js")).store;
