import { getGalleryAssets } from "../lib/gallery";
import GalleryClient from "../components/GalleryClient";
import SiteHeader from "../components/SiteHeader";
import Footer from "../components/Footer";

export default function GaleriePage() {
  const assets = getGalleryAssets();
  return <><SiteHeader /><GalleryClient allAssets={assets} /><Footer /></>;
}
