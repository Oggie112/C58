import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Image from 'next/image'
import { PortableText } from 'next-sanity'
import { getPostBySlug } from '@/sanity/fetch'
import { getDynamicFetchOptions, getMetadataFetchOptions } from '@/sanity/fetchOptions'
import { urlFor } from '@/sanity/image'
import { formatEventDate } from '@/lib/dateFormat'
import portableTextComponents from '@/lib/portableTextComponents'
import { shareMetadata } from '@/lib/shareMetadata'

// No generateStaticParams: under Cache Components an empty result fails the
// build, and there are no posts yet. Post pages render on request (their
// data is still cached), so the route is allowed to block. As the layout
// streams first, an unknown slug gets the 404 page with noindex but a 200
// status — accepted while there are no posts to link to.
// Once the blog has content, restore generateStaticParams (returning
// getAllPostSlugs(PUBLISHED_FETCH_OPTIONS)) and remove this: unlisted slugs
// then render fully before sending, restoring real 404s.
export const instant = false

export async function generateMetadata(
	{ params }: PageProps<'/posts/[slug]'>
): Promise<Metadata> {
	const { slug } = await params
	const post = await getPostBySlug(slug, await getMetadataFetchOptions())
	if (!post) return {}

	const ogImage = post.image
		? urlFor(post.image).width(1200).height(630).url()
		: undefined

	return {
		title: post.title,
		openGraph: shareMetadata({ title: post.title, imageUrl: ogImage }),
	}
}

export default async function PostPage({ params }: PageProps<'/posts/[slug]'>) {
	const { slug } = await params
	const post = await getPostBySlug(slug, await getDynamicFetchOptions())

	if (!post) notFound()

	const imageUrl = post.image
		? urlFor(post.image).width(1200).height(675).url()
		: null

	return (
		<article className="pt-24 pb-32 px-4 md:px-6">
			<div className="max-w-[760px] mx-auto">
				<div className="mb-10">
					<div className="w-15 h-px bg-c58-ice mb-6" />
					<span className="font-body text-label text-c58-ice uppercase tracking-[0.15em] block mb-4">
						{formatEventDate(post.date)}
					</span>
					<h1 className="font-display font-bold text-display uppercase leading-[0.9] tracking-[0.04em] text-c58-white">
						{post.title}
					</h1>
				</div>

				{imageUrl && (
					<div className="relative w-full aspect-video mb-12 overflow-hidden">
						<Image
							src={imageUrl}
							alt={`Image for ${post.title}`}
							fill
							sizes="(min-width: 808px) 760px, 100vw"
							priority
							className="object-cover"
						/>
					</div>
				)}

				{post.body && (
					<PortableText value={post.body} components={portableTextComponents} />
				)}
			</div>
		</article>
	)
}
