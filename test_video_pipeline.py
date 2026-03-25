import torch
from diffusers import AnimateDiffPipeline, MotionAdapter
import imageio
import numpy as np
import time

def generate_test_video():
    print("🚀 Starting DR Studios CPU Video Generation Pipeline...")
    
    # 1. Load pre-distilled 4-step model
    print("📦 Loading AnimateDiff-Lightning 4-step model...")
    try:
        adapter = MotionAdapter.from_pretrained("ByteDance/AnimateDiff-Lightning")
        pipe = AnimateDiffPipeline.from_pretrained(
            "emilianJR/epiCRealism", 
            motion_adapter=adapter, 
            torch_dtype=torch.float32 # CPU uses FP32
        )
    except Exception as e:
        print(f"❌ Error loading model: {e}")
        print("💡 Tip: Make sure you have enough RAM and internet connection to download models.")
        return

    # 2. Quantize for CPU speed
    print("⚡ Applying INT8 dynamic quantization for CPU speedup...")
    pipe.unet = torch.quantization.quantize_dynamic(
        pipe.unet, {torch.nn.Linear}, dtype=torch.qint8
    )

    # 3. Generate! (4 steps only!)
    prompt = "a cat walking across a room, high quality, cinematic"
    print(f"🎬 Generating video for prompt: '{prompt}'")
    print("⏳ This may take 5-10 minutes on an i7-4790...")
    
    start_time = time.time()
    with torch.no_grad():
        output = pipe(
            prompt=prompt,
            num_inference_steps=4, # Fast 4-step distillation
            guidance_scale=1.0,
            num_frames=16,
            width=256,
            height=256
        )
    
    end_time = time.time()
    duration = end_time - start_time
    print(f"✅ Generation complete in {duration:.2f} seconds!")

    # 4. Save
    video_frames = output.frames[0] # List of PIL images
    # Convert PIL images to numpy arrays for imageio
    video_np = [np.array(frame) for frame in video_frames]
    
    output_filename = "first_video.mp4"
    imageio.mimsave(output_filename, video_np, fps=8)
    print(f"🎉 Video saved as {output_filename}")

if __name__ == "__main__":
    generate_test_video()
