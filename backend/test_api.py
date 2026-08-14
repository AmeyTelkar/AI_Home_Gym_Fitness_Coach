import requests
import sys

url = "http://localhost:8000/api/v1/analysis/upload"
video_path = r"E:\AI pose Detection System\train-20260320T163314Z-1-002\train\BodyWeightSquats\v_BodyWeightSquats_g01_c02.avi"
exercise_type = "BodyWeightSquats"

try:
    with open(video_path, 'rb') as f:
        files = {'file': ('test.avi', f, 'video/avi')}
        data = {'exercise_type': exercise_type}
        print(f"Uploading {video_path}...")
        response = requests.post(url, files=files, data=data)
        
        print(f"Status: {response.status_code}")
        print(f"Response: {response.text}")
        
except Exception as e:
    print(f"Error: {e}")
