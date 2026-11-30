"use strict";
require("./backup").restoreIfEmpty().catch(() => {}).then(() => process.exit(0));
