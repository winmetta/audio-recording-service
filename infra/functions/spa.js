// CloudFront Function (cloudfront-js-2.0) for the web app: a screen's address
// (/record/list) has no file, so it gets index.html. A file has a dot in its
// last segment. A distribution-wide error page would also replace the API's own
// 403 and 404 answers, so the rewrite is done here, on the web app only.
// eslint-disable-next-line no-unused-vars
function handler(event) {
  var request = event.request;
  var last = request.uri.substring(request.uri.lastIndexOf("/") + 1);
  if (last.indexOf(".") === -1) request.uri = "/index.html";
  return request;
}
