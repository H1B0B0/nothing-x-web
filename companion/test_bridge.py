from http.client import HTTPConnection
from http.server import HTTPServer
from threading import Thread
import unittest
from bridge import Shortcut, handler


class BridgeTest(unittest.TestCase):
    def setUp(self):
        self.events = []
        self.shortcut = Shortcut({"Teams": [17, 32], "Discord/F13": [124]},
                                 lambda key, down: self.events.append((key, down)), lambda: True)

    def test_release(self):
        for _ in range(3):
            self.shortcut.handle("Teams", "down")
        self.shortcut.expiry = 0
        self.shortcut.tick()
        self.assertEqual(self.events, [(17, True), (32, True), (32, False), (17, False)])

    def test_focus(self):
        self.shortcut.teams_active = lambda: False
        self.assertFalse(self.shortcut.handle("Teams", "down"))
        self.assertFalse(self.events)

    def test_loopback(self):
        origin = "http://localhost:5173"
        with HTTPServer(("127.0.0.1", 0), handler(origin, "secret", self.shortcut)) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                def post(path, host="127.0.0.1:39173", token="secret", site=origin):
                    client = HTTPConnection(*server.server_address, timeout=2)
                    client.request("POST", path, headers={"Host": host, "Origin": site,
                                                          "Authorization": "Bearer " + token})
                    status = client.getresponse().status
                    client.close()
                    return status
                self.assertEqual(post("/Discord/F13/down", site="https://example.com"), 403)
                self.assertEqual(post("/Discord/F13/down", token="wrong"), 403)
                self.assertEqual(post("/Discord/F13/down", host="example.org"), 403)
                self.assertEqual(post("/arbitrary/down"), 403)
                self.assertEqual(post("/Discord/F2/down"), 403)
                self.assertEqual(post("/Discord/F13/check"), 204)
                self.assertFalse(self.events)
                self.assertEqual(post("/Discord/F13/down"), 204)
                self.assertEqual(post("/Discord/F13/up"), 204)
                self.assertEqual(self.events, [(124, True), (124, False)])
            finally:
                server.shutdown()
                thread.join()
