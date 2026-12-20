import base64
import binascii
import hashlib
import json
import os
import re
import time
import uuid

import boto3
from botocore.exceptions import ClientError

db = boto3.client("dynamodb")
faces = boto3.client("rekognition")


def response(status, body):
    return {"statusCode": status, "headers": {"content-type": "application/json", "cache-control": "no-store"},
            "body": json.dumps(body)}


def handler(event, context):
    try:
        raw = event.get("body") or ""
        if event.get("isBase64Encoded") or len(raw) > 400000:
            return response(400, {"error": {"message": "Capture a smaller camera image."}})
        data = json.loads(raw)
        email = str(data.get("email", "")).strip().lower()
        match = re.fullmatch(r"[^\s@]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)", email)
        allowed = os.environ.get("ALLOWED_EMAIL_SUFFIXES", ".ac.in,.edu").split(",")
        demos = os.environ.get("DEMO_EMAIL_WHITELIST", "").split(",")
        if not match or not (any(match[1].endswith(s.strip()) for s in allowed if s.strip().startswith("."))
                             or email in demos or match[1] in demos):
            return response(400, {"error": {"message": "Enter your campus email first."}})
        image = base64.b64decode(data.get("image", ""), validate=True)
        if not 1000 <= len(image) <= 280000:
            return response(400, {"error": {"message": "Capture a clear camera image."}})
        # Persist rate limits and signup proof only. Camera images never enter the database.
        now = int(time.time())
        email_key = hashlib.sha256(email.encode()).hexdigest()
        ip = event.get("requestContext", {}).get("http", {}).get("sourceIp", "")
        for label, value, maximum in [("EMAIL", email_key, 8), ("IP", hashlib.sha256(ip.encode()).hexdigest(), 30)]:
            db.update_item(TableName=os.environ["TABLE_NAME"],
                           Key={"PK": {"S": "FACE_RATE#" + label + "#" + value}, "SK": {"S": str(now // 600)}},
                           UpdateExpression="SET expiresAt = :expiry ADD attempts :one",
                           ConditionExpression="attribute_not_exists(attempts) OR attempts < :max",
                           ExpressionAttributeValues={":expiry": {"N": str(now + 1200)}, ":one": {"N": "1"}, ":max": {"N": str(maximum)}})
        result = faces.detect_faces(Image={"Bytes": image}, Attributes=["DEFAULT"])
        detected = result.get("FaceDetails", [])
        if len(detected) != 1 or detected[0].get("Confidence", 0) < 95:
            return response(422, {"error": {"message": "Keep exactly one face visible and try again."}})
        token = str(uuid.uuid4())
        db.put_item(TableName=os.environ["TABLE_NAME"], Item={
            "PK": {"S": "FACE_PROOF#" + token}, "SK": {"S": "PROOF"}, "email": {"S": email},
            "expiresAt": {"N": str(now + 300)}},
            ConditionExpression="attribute_not_exists(PK)")
        return response(200, {"token": token, "expiresIn": 300})
    except (ValueError, TypeError, AttributeError, binascii.Error):
        return response(400, {"error": {"message": "Capture a camera image and retry."}})
    except ClientError as error:
        if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
            return response(429, {"error": {"message": "Too many attempts. Try again in ten minutes."}})
        return response(503, {"error": {"message": "Face check is unavailable. Try again shortly."}})
