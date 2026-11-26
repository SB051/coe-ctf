import { app } from "./app";
import { env } from "./env";

app.listen(env.API_PORT);
console.log(`api listening on http://localhost:${env.API_PORT}`);
