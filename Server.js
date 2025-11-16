const express = require('express');
const app = express();

app.get("/", (req, res) => res.send("Knight SMP Bot is online!"));

app.listen(process.env.PORT, () => console.log(`Server running on port ${process.env.PORT}`));
