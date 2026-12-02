import Image from "next/image";
import logo from "../../public/logo-squircle.png";

export const FullScreenLoading = () => {
  return (
    <div className="flex items-center justify-center min-h-screen">
      <Image
        src={logo}
        alt="useSend"
        width={45}
        height={45}
        unoptimized
        className="mx-auto"
      />
    </div>
  );
};
