import asyncio
import os
import sys

from kinetix.backend.ai.inference_pipeline import KinetiXPipeline

async def test():
    print('Loading pipeline...')
    pipe = KinetiXPipeline()
    video_path = r'E:\AI pose Detection System\train-20260320T163314Z-1-002\train\BodyWeightSquats\v_BodyWeightSquats_g01_c02.avi'
    print(f'Testing video: {video_path}')
    
    try:
        generator = pipe.analyze_video(video_path, 'BodyWeightSquats')
        print('Starting generator...')
        frames_processed = 0
        for frame_data in generator:
            frames_processed += 1
            if frames_processed == 5:
                print(f'Successfully processed first few frames! Data keys: {frame_data.keys()}')
                break
        print(f'PIPELINE IS WORKING! Processed {frames_processed} frames successfully.')
    except Exception as e:
        import traceback
        traceback.print_exc()

if __name__ == '__main__':
    asyncio.run(test())
