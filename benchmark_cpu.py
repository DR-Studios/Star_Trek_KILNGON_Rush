import torch
import time
import numpy as np

def benchmark_cpu():
    print("🚀 DR Studios CPU Benchmark for i7-4790 (AI-centric)...")
    
    # 1. Matrix Multiplication (GEMM) - Core of AI
    print("⚡ Benchmarking Matrix Multiplication (GEMM)...")
    size = 4096
    A = torch.randn(size, size)
    B = torch.randn(size, size)
    
    start_time = time.time()
    C = torch.matmul(A, B)
    end_time = time.time()
    
    duration = end_time - start_time
    gflops = (2 * size**3) / (duration * 1e9)
    print(f"✅ Matrix Multiplication (4096x4096) took {duration:.2f} seconds.")
    print(f"📈 Estimated Performance: {gflops:.2f} GFLOPS")

    # 2. Quantization (INT8) - Key for CPU speedup
    print("\n⚡ Benchmarking INT8 Quantized Operations...")
    linear = torch.nn.Linear(size, size)
    quantized_linear = torch.quantization.quantize_dynamic(
        linear, {torch.nn.Linear}, dtype=torch.qint8
    )
    
    x = torch.randn(1, size)
    
    # Warmup
    _ = quantized_linear(x)
    
    start_time = time.time()
    for _ in range(100):
        _ = quantized_linear(x)
    end_time = time.time()
    
    duration = (end_time - start_time) / 100
    print(f"✅ Quantized Linear Layer (4096x4096) took {duration*1000:.2f} ms per inference.")

    # 3. Memory Bandwidth (Estimated)
    print("\n⚡ Estimating Memory Bandwidth...")
    mem_size = 1024 * 1024 * 128 # 128 million floats = 512MB
    data = torch.randn(mem_size)
    
    start_time = time.time()
    data_copy = data.clone()
    end_time = time.time()
    
    duration = end_time - start_time
    bandwidth = (mem_size * 4 * 2) / (duration * 1e9) # Read + Write (4 bytes per float)
    print(f"✅ Memory Copy (512MB) took {duration:.2f} seconds.")
    print(f"📈 Estimated Bandwidth: {bandwidth:.2f} GB/s")

    print("\n📊 Summary for DR Studios Master Plan:")
    if gflops > 100:
        print("✅ CPU is ready for Mamba-3 and FourierKAN!")
    else:
        print("⚠️ CPU performance is low; prioritize INT4/W8A8 quantization.")
        
    if bandwidth > 20:
        print("✅ Memory bandwidth is sufficient for real-time latent decoding.")
    else:
        print("⚠️ Memory bandwidth bottleneck detected; use neural codecs (MAGVIT-2).")

if __name__ == "__main__":
    benchmark_cpu()
