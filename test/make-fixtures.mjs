// Build tiny, entirely synthetic HAR 1.2 files. No live sites or recordings.
import { writeFileSync } from "node:fs";
const dir = new URL("../fixtures/", import.meta.url);
const a = "https://app.example.test", b = "https://id.example.test";
function entry(url, status, target = "", tick = 0) {
  return {
    startedDateTime: new Date(Date.UTC(2026,0,1) + tick * 100).toISOString(), time: 10,
    request: { method: "GET", url, httpVersion: "HTTP/1.1", headers: [], cookies: [], queryString: [], headersSize: -1, bodySize: 0 },
    response: { status, statusText: "", httpVersion: "HTTP/1.1", headers: target ? [{ name: "Location", value: target }] : [],
      cookies: [], content: { size: 0, mimeType: "text/plain" }, redirectURL: target, headersSize: -1, bodySize: 0 },
    cache: {}, timings: { send: 0, wait: 10, receive: 0 }
  };
}
function save(name, entries) {
  const har = { log: {version: "1.2", creator: {name: "synthetic", version: "1"}, entries} };
  writeFileSync(new URL(name + ".har", dir), JSON.stringify(har, null, 2) + "\n");
}
const login = a + "/login", id = b + "/auth";
save("loop", [entry(login,302,id), entry(id,302,login,1), entry(login,302,id,2)]);
save("success", [entry(login,302,id), entry(id,302,a+"/callback",1), entry(a+"/callback",200,"",2)]);
save("truncated", [entry(login,302,id), entry(id,302,a+"/absent",1), entry(id,200,"",2)]);
save("relative", [entry(a+"/dir/start",307,"../done?q=1#part"), entry(a+"/done?q=1",200,"",1)]);
save("concurrent", [entry(login,302,id), entry(b+"/asset",200,"",0), entry(id,200,"",1)]);
const conflict = entry(login,302,id);
conflict.response.headers[0].value = "/other";
save("bad-targets", [conflict, entry(id,302,"http://[")]);
const secret = entry(a + "/CANARY_PATH?q=CANARY_QUERY",302,"/done?state=CANARY_STATE");
secret.request.headers.push({name:"Authorization",value:"Bearer CANARY_AUTH"});
secret.response.headers.push({name:"Set-Cookie",value:"sid=CANARY_COOKIE"});
secret.response.content.text = "CANARY_BODY";
secret.request.postData = {mimeType:"text/plain",text:"CANARY_POST"};
secret._vendor = {stack:"CANARY_EXTENSION"};
save("canaries", [secret, entry(a+"/done?state=CANARY_STATE",200,"",1)]);
const markup = entry(login,302,"/<img id=CANARY_MARKUP>");
markup.response.content.text = '<script type="application/json" id="CANARY_DOM">{"tag":"synthetic"}</script>';
save("markup", [markup, entry(a+"/%3Cimg%20id=CANARY_MARKUP%3E",200,"",1)]);
