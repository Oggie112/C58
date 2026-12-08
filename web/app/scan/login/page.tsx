import CodeSignInForm from '@/app/components/CodeSignInForm'
import { signIn } from './actions'

export default function ScanLoginPage() {
	return (
		<article className="pt-24 pb-32 px-4 md:px-6">
			<div className="max-w-[760px] mx-auto">
				<div className="w-15 h-px bg-c58-ice mb-6" />
				<p className="font-body text-label text-c58-ice uppercase tracking-[0.15em] mb-4">Staff</p>
				<h1 className="font-display font-bold text-display uppercase leading-[0.9] tracking-[0.04em] text-c58-white mb-10">
					Door sign-in
				</h1>
				<CodeSignInForm action={signIn} label="Staff code" />
			</div>
		</article>
	)
}
