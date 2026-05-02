const http = require("node:http");
const { URL } = require("node:url");
const { beginRequest, getMetricsSnapshot, getPrometheusMetrics } = require("./metrics");

const PORT = Number.parseInt(process.env.PORT || "8080", 10);

const services = {
  rider: process.env.RIDER_SERVICE_URL || "http://localhost:8081",
  driver: process.env.DRIVER_SERVICE_URL || "http://localhost:3003",
  trip: process.env.TRIP_SERVICE_URL || "http://localhost:3002",
  payment: process.env.PAYMENT_SERVICE_URL || "http://localhost:8082",
  rating: process.env.RATING_SERVICE_URL || "http://localhost:8085"
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(body),
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "content-type, x-correlation-id",
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS"
  });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];

  for await (const chunk of req) {
    chunks.push(chunk);
  }

  if (chunks.length === 0) {
    return undefined;
  }

  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : undefined;
}

function appendSearch(target, incomingUrl) {
  const source = new URL(incomingUrl, "http://gateway.local");
  const url = new URL(target);
  url.search = source.search;
  return url.toString();
}

async function callService({ method, url, body, headers = {} }) {
  const response = await fetch(url, {
    method,
    headers: body
      ? { "Content-Type": "application/json", ...headers }
      : headers,
    body: body ? JSON.stringify(body) : undefined
  });

  const text = await response.text();
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json") && text
    ? JSON.parse(text)
    : text;

  if (!response.ok) {
    const message = typeof payload === "object" && payload !== null
      ? payload.message || payload.error || "Upstream service request failed"
      : payload || "Upstream service request failed";
    const error = new Error(message);
    error.status = response.status;
    error.details = payload;
    throw error;
  }

  return payload;
}

function riderData(response) {
  return response && response.data !== undefined ? response.data : response;
}

function driverData(response) {
  return response && response.data !== undefined ? response.data : response;
}

async function routeRequest(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const path = url.pathname;

  if (req.method === "OPTIONS") {
    sendJson(res, 204, {});
    return;
  }

  if (req.method === "GET" && path === "/health") {
    sendJson(res, 200, {
      status: "UP",
      service: "vroom-gateway",
      upstreams: services
    });
    return;
  }

  if (req.method === "GET" && path === "/metrics") {
    sendJson(res, 200, getMetricsSnapshot());
    return;
  }

  if (req.method === "GET" && path === "/metrics/prometheus") {
    const body = getPrometheusMetrics();
    res.writeHead(200, {
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
      "Content-Length": Buffer.byteLength(body),
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "content-type, x-correlation-id",
      "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS"
    });
    res.end(body);
    return;
  }

  if (path === "/api/riders" && req.method === "GET") {
    const response = await callService({
      method: "GET",
      url: appendSearch(`${services.rider}/v1/riders`, req.url)
    });
    sendJson(res, 200, { data: riderData(response) });
    return;
  }

  if (path === "/api/riders" && req.method === "POST") {
    const response = await callService({
      method: "POST",
      url: `${services.rider}/v1/riders`,
      body: await readBody(req)
    });
    sendJson(res, 201, { data: riderData(response) });
    return;
  }

  const riderLookup = path.match(/^\/api\/riders\/([^/]+)$/);
  if (riderLookup && req.method === "GET") {
    const response = await callService({
      method: "GET",
      url: `${services.rider}/v1/riders/${encodeURIComponent(riderLookup[1])}`
    });
    sendJson(res, 200, { data: riderData(response) });
    return;
  }

  if (riderLookup && req.method === "PUT") {
    const response = await callService({
      method: "PUT",
      url: `${services.rider}/v1/riders/${encodeURIComponent(riderLookup[1])}`,
      body: await readBody(req)
    });
    sendJson(res, 200, { data: riderData(response) });
    return;
  }

  const riderTripReport = path.match(/^\/api\/riders\/([^/]+)\/trips\/report$/);
  if (riderTripReport && req.method === "GET") {
    const response = await callService({
      method: "GET",
      url: `${services.trip}/v1/trips/reports/riders/${encodeURIComponent(riderTripReport[1])}`
    });
    sendJson(res, 200, response);
    return;
  }

  if (path === "/api/drivers" && req.method === "GET") {
    const response = await callService({
      method: "GET",
      url: appendSearch(`${services.driver}/v1/drivers`, req.url)
    });
    sendJson(res, 200, {
      count: response.count ?? (Array.isArray(response.data) ? response.data.length : 0),
      data: driverData(response)
    });
    return;
  }

  if (path === "/api/drivers" && req.method === "POST") {
    const response = await callService({
      method: "POST",
      url: `${services.driver}/v1/drivers`,
      body: await readBody(req)
    });
    sendJson(res, 201, { data: driverData(response) });
    return;
  }

  const driverLookup = path.match(/^\/api\/drivers\/([^/]+)$/);
  if (driverLookup && req.method === "GET") {
    const response = await callService({
      method: "GET",
      url: `${services.driver}/v1/drivers/${encodeURIComponent(driverLookup[1])}`
    });
    sendJson(res, 200, { data: driverData(response) });
    return;
  }

  if (driverLookup && req.method === "PUT") {
    const response = await callService({
      method: "PUT",
      url: `${services.driver}/v1/drivers/${encodeURIComponent(driverLookup[1])}`,
      body: await readBody(req)
    });
    sendJson(res, 200, { data: driverData(response) });
    return;
  }

  const driverTripReport = path.match(/^\/api\/drivers\/([^/]+)\/trips\/report$/);
  if (driverTripReport && req.method === "GET") {
    const response = await callService({
      method: "GET",
      url: `${services.trip}/v1/trips/reports/drivers/${encodeURIComponent(driverTripReport[1])}`
    });
    sendJson(res, 200, response);
    return;
  }

  const driverStatus = path.match(/^\/api\/drivers\/([^/]+)\/status$/);
  if (driverStatus && req.method === "PATCH") {
    const response = await callService({
      method: "PATCH",
      url: `${services.driver}/v1/drivers/${encodeURIComponent(driverStatus[1])}/status`,
      body: await readBody(req)
    });
    sendJson(res, 200, { data: driverData(response) });
    return;
  }

  if (path === "/api/payments" && req.method === "GET") {
    const response = await callService({
      method: "GET",
      url: appendSearch(`${services.payment}/v1/payments`, req.url)
    });
    sendJson(res, 200, { data: response });
    return;
  }

  const ratingByTrip = path.match(/^\/api\/trips\/([^/]+)\/ratings$/);
  if (ratingByTrip && req.method === "GET") {
    const response = await callService({
      method: "GET",
      url: `${services.rating}/v1/trips/${encodeURIComponent(ratingByTrip[1])}/ratings`
    });
    sendJson(res, 200, { data: response });
    return;
  }

  const createTripRating = path.match(/^\/api\/trips\/([^/]+)\/rating$/);
  if (createTripRating && req.method === "POST") {
    const correlationId = req.headers["x-correlation-id"];
    const response = await callService({
      method: "POST",
      url: `${services.rating}/v1/trips/${encodeURIComponent(createTripRating[1])}/rating`,
      body: await readBody(req),
      headers: correlationId ? { "X-Correlation-Id": correlationId } : {}
    });
    sendJson(res, 201, { data: response });
    return;
  }

  const ratingSummary = path.match(/^\/api\/ratings\/(RIDER|DRIVER)\/([^/]+)\/summary$/);
  if (ratingSummary && req.method === "GET") {
    const response = await callService({
      method: "GET",
      url: `${services.rating}/v1/ratings/${ratingSummary[1]}/${encodeURIComponent(ratingSummary[2])}/summary`
    });
    sendJson(res, 200, { data: response });
    return;
  }

  const paymentLookup = path.match(/^\/api\/payments\/([^/]+)$/);
  if (paymentLookup && req.method === "GET") {
    const response = await callService({
      method: "GET",
      url: `${services.payment}/v1/payments/${encodeURIComponent(paymentLookup[1])}`
    });
    sendJson(res, 200, { data: response });
    return;
  }

  if (path === "/api/trips" && req.method === "POST") {
    const response = await callService({
      method: "POST",
      url: `${services.trip}/v1/trips`,
      body: await readBody(req)
    });
    sendJson(res, 201, { data: response });
    return;
  }

  const tripAction = path.match(/^\/api\/trips\/([^/]+)\/(accept|start|cancel|complete)$/);
  if (tripAction && req.method === "POST") {
    const [, tripId, action] = tripAction;
    const response = await callService({
      method: "POST",
      url: `${services.trip}/v1/trips/${tripId}/${action}`
    });

    if (["cancel", "complete"].includes(action)) {
      const trip = await callService({
        method: "GET",
        url: `${services.trip}/v1/trips/${tripId}`
      });
      sendJson(res, 200, { message: response.message, data: trip });
      return;
    }

    sendJson(res, 200, response);
    return;
  }

  const tripLookup = path.match(/^\/api\/trips\/([^/]+)$/);
  if (tripLookup && req.method === "GET") {
    const response = await callService({
      method: "GET",
      url: `${services.trip}/v1/trips/${tripLookup[1]}`
    });
    sendJson(res, 200, { data: response });
    return;
  }

  sendJson(res, 404, { error: "Route not found" });
}

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, `http://${req.headers.host}`).pathname;
  const completeRequest = beginRequest(req.method, pathname);
  res.on("finish", () => completeRequest(res.statusCode));
  routeRequest(req, res).catch((error) => {
    sendJson(res, error.status || 500, {
      error: error.message,
      details: error.details
    });
  });
});

server.listen(PORT, () => {
  console.log(`vroom-gateway listening on port ${PORT}`);
});
