import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import tseslint from "typescript-eslint";
import { logicConfig } from "./eslint.logic.config.js";

export default tseslint.config(...logicConfig, eslintPluginPrettier);
