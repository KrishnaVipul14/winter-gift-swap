import base64
import importlib.util
import json
import os
import sys
import types
import unittest
from unittest.mock import Mock, patch

db, faces = Mock(), Mock()
fake_boto = types.ModuleType("boto3")
fake_boto.client = lambda name: db if name == "dynamodb" else faces
fake_exceptions = types.ModuleType("botocore.exceptions")
fake_exceptions.ClientError = type("ClientError", (Exception,), {})
with patch.dict(sys.modules, {"boto3": fake_boto, "botocore.exceptions": fake_exceptions}):
    spec = importlib.util.spec_from_file_location("face_check", os.path.join(os.path.dirname(__file__), "index.py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)


class FaceCheckTests(unittest.TestCase):
    def setUp(self):
        db.reset_mock()
        faces.reset_mock()
        os.environ["TABLE_NAME"] = "test"
        self.event = {"body": json.dumps({"email": "student@campus.edu", "image": base64.b64encode(b"x" * 2000).decode()})}

    def test_proof_only_for_one_confident_face(self):
        for detected in [[], [{"Confidence": 99}, {"Confidence": 99}], [{"Confidence": 50}]]:
            faces.detect_faces.return_value = {"FaceDetails": detected}
            self.assertEqual(module.handler(self.event, None)["statusCode"], 422)
        db.put_item.assert_not_called()
        faces.detect_faces.return_value = {"FaceDetails": [{"Confidence": 99}]}
        self.assertEqual(module.handler(self.event, None)["statusCode"], 200)
        item = db.put_item.call_args.kwargs["Item"]
        self.assertEqual(item["email"]["S"], "student@campus.edu")
        self.assertNotIn("image", item)

    def test_invalid_email_never_calls_face_service(self):
        self.event["body"] = json.dumps({"email": "visitor@example.com", "image": ""})
        self.assertEqual(module.handler(self.event, None)["statusCode"], 400)
        faces.detect_faces.assert_not_called()
