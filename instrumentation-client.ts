import { initBotId } from "botid/client/core";

// Must match the route that calls checkBotId(), or every visitor is treated as a bot.
initBotId({ protect: [{ path: "/api/checkin", method: "POST" }] });
