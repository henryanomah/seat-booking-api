import { app } from "./server.ts";
import { env } from "./config/env.ts";

app.listen(env.PORT, () => {
  console.log(`Server running at http://localhost://${env.PORT}`);
});
